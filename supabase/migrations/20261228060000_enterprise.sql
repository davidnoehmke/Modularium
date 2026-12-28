create schema licensing;
revoke all on schema licensing from public,anon,authenticated;
grant usage on schema licensing to authenticated;
create extension if not exists pg_cron;

create table licensing.tenants(
 id uuid primary key default gen_random_uuid(), name text not null check(length(trim(name)) between 1 and 80),
 color text not null default '#187461' check(color ~ '^#[0-9a-fA-F]{6}$'));
create table licensing.members(
 tenant uuid references licensing.tenants not null, account uuid references auth.users on delete cascade not null,
 role text not null check(role in ('owner','admin','finance','viewer')), primary key(tenant,account));
create index members_account on licensing.members(account);
create table licensing.contracts(
 id uuid primary key default gen_random_uuid(), tenant uuid not null references licensing.tenants,
 reference text unique not null check(length(trim(reference))>0), terms text not null check(length(trim(terms))>0),
 module text not null check(module in ('room','light','substrate','calendar')),
 domain text not null check(domain=lower(domain) and domain ~ '^[a-z0-9][a-z0-9.-]+[.][a-z]{2,}$'),
 starts date not null, ends date not null, check(ends>starts and ends<=starts+3660),
 status text not null default 'draft' check(status in ('draft','active','paused','revoked')),
 enabled boolean not null default false, cadence text not null check(cadence in ('once','monthly')),
 cents bigint not null check(cents between 0 and 1000000000),unique(tenant,id));
create table licensing.charges(
 id bigint generated always as identity primary key,tenant uuid not null, contract uuid not null,
 due date not null,cents bigint not null,paid_at timestamptz,unique(contract,due),
 foreign key(tenant,contract) references licensing.contracts(tenant,id));
create index charges_by_tenant on licensing.charges(tenant,contract);
create table licensing.events(
 id bigint generated always as identity primary key,tenant uuid not null,at timestamptz not null default now(),
 actor uuid,kind text not null,previous jsonb,current_value jsonb);
create index events_tenant on licensing.events(tenant,id desc);

do $$
declare t text;
begin
 foreach t in array array['tenants','members','contracts','charges','events'] loop
 execute format('alter table licensing.%I enable row level security',t);
 execute format('revoke all on licensing.%I from public,anon,authenticated',t);
 execute format('grant select on licensing.%I to authenticated',t);
 end loop;
end $$;

create function licensing.record_event() returns trigger language plpgsql security definer set search_path='' as $$
declare v jsonb=coalesce(to_jsonb(new),to_jsonb(old));
begin
 insert into licensing.events(tenant,actor,kind,previous,current_value)
 values(coalesce(v->>'tenant',v->>'id')::uuid,auth.uid(),tg_table_name||'.'||tg_op,to_jsonb(old),to_jsonb(new));
 return null;
end $$;
do $$ declare t text;
begin
 foreach t in array array['tenants','members','contracts','charges'] loop
 execute format('create trigger log_change after insert or update or delete on licensing.%I for each row execute function licensing.record_event()',t);
 end loop;
end $$;

create function licensing.my_role(org uuid) returns text language sql stable security definer set search_path='' as $$
 select m.role from licensing.members m join auth.users u on u.id=m.account
 where m.tenant=org and m.account=auth.uid() and u.email_confirmed_at is not null
 and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now())
$$;
create policy mine on licensing.tenants for select to authenticated using(licensing.my_role(id) is not null);
create policy members on licensing.members for select to authenticated using(licensing.my_role(tenant) in ('owner','admin') or account=auth.uid());
create policy contracts on licensing.contracts for select to authenticated using(licensing.my_role(tenant) in ('owner','finance','admin'));
create policy charges on licensing.charges for select to authenticated using(licensing.my_role(tenant) in ('owner','finance'));
create policy events on licensing.events for select to authenticated using(licensing.my_role(tenant)='owner');

-- All dates in UTC. No catch-up across pauses. A unique billing date makes retries safe.
create function licensing.bill() returns void language sql security definer set search_path='' as $$
 insert into licensing.charges(tenant,contract,due,cents)
 select tenant,id,d,cents from licensing.contracts
 cross join (select (now() at time zone 'UTC')::date d) clock
 where status='active' and d>=starts and d<ends and cents>0
 and (d=starts or (cadence='monthly' and
 extract(day from d)=least(extract(day from starts),extract(day from date_trunc('month',d)+interval '1 month - 1 day'))))
 on conflict(contract,due) do nothing
$$;
select cron.schedule('modularium-billing','7 * * * *','select licensing.bill()');

create function licensing.allowed(org uuid, product text, host text) returns boolean language sql stable security definer set search_path='' as $$
 select licensing.my_role(org) is not null and exists(
 select from licensing.contracts where tenant=org and module=product and domain=lower(host)
 and status='active' and enabled and (now() at time zone 'UTC')::date>=starts and (now() at time zone 'UTC')::date<ends)
$$;

create function licensing.portal(org uuid, op text, payload jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare r text; target uuid; result jsonb;
begin
 if auth.uid() is null then raise insufficient_privilege; end if;
 if op='list' then
 return coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'role',licensing.my_role(id)) order by name)
 from licensing.tenants where licensing.my_role(id) is not null),'[]');
 end if;
 if op<>'read' then perform 1 from licensing.tenants where id=org for update; end if;
 r:=licensing.my_role(org);
 if r is null then raise insufficient_privilege; end if;
 if op='brand' and r in ('owner','admin') then
 update licensing.tenants set name=trim(payload->>'name'),color=payload->>'color' where id=org;
 elsif op='toggle' and r in ('owner','admin') then
 update licensing.contracts set enabled=(payload->>'enabled')::boolean
 where tenant=org and id=(payload->>'id')::uuid and status='active'
 and (now() at time zone 'UTC')::date>=starts and (now() at time zone 'UTC')::date<ends;
 if not found then raise insufficient_privilege; end if;
 elsif op='member' and r='owner' then
 target:=(payload->>'account')::uuid;
 if target=auth.uid() or exists(select from licensing.members where tenant=org and account=target and role='owner') then raise insufficient_privilege; end if;
 if payload->>'role'='remove' then
 delete from licensing.members where tenant=org and account=target;
 if not found then raise insufficient_privilege; end if;
 elsif payload->>'role' in ('admin','finance','viewer') and exists(select from auth.users where id=target and email_confirmed_at is not null and deleted_at is null) then
 insert into licensing.members values(org,target,payload->>'role')
 on conflict(tenant,account) do update set role=excluded.role;
 else raise insufficient_privilege; end if;
 elsif op is distinct from 'read' then raise insufficient_privilege;
 end if;
 select jsonb_build_object('name',name,'color',color,'role',r,
 'licenses',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'module',module,'domain',domain,'starts',starts,'ends',ends,'status',status,'enabled',enabled,
 'available',status='active' and (now() at time zone 'UTC')::date>=starts and (now() at time zone 'UTC')::date<ends)
 || case when r in ('owner','finance','admin') then jsonb_build_object('reference',reference,'terms',terms,'cents',cents,'cadence',cadence) else '{}'::jsonb end order by starts desc)
 from licensing.contracts c where tenant=org and status<>'draft'),'[]'),
 'team',case when r in ('owner','admin') then (select jsonb_agg(jsonb_build_object('account',account,'role',role)) from licensing.members where tenant=org) end,
 'charges',case when r in ('owner','finance') then (select jsonb_agg(to_jsonb(b) order by due desc) from licensing.charges b where tenant=org) end,
 'events',case when r='owner' then (select jsonb_agg(to_jsonb(e) order by id desc) from (select id,at,actor,kind from licensing.events where tenant=org order by id desc limit 100) e) end)
 into result from licensing.tenants where id=org;
 return result;
end $$;

create function public.modularium_portal(org uuid,op text,payload jsonb default '{}') returns jsonb language sql security invoker set search_path='' as $$
 select licensing.portal(org,op,payload)
$$;
create function public.modularium_entitled(org uuid,product text,host text) returns boolean language sql stable security invoker set search_path='' as $$
 select licensing.allowed(org,product,host)
$$;
revoke execute on all functions in schema licensing from public,anon,authenticated;
grant execute on function licensing.my_role(uuid),licensing.allowed(uuid,text,text),licensing.portal(uuid,text,jsonb) to authenticated;
revoke execute on function public.modularium_portal(uuid,text,jsonb),public.modularium_entitled(uuid,text,text) from public,anon;
grant execute on function public.modularium_portal(uuid,text,jsonb),public.modularium_entitled(uuid,text,text) to authenticated;
