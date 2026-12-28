-- Additive, no paid services or external data provider.
alter table licensing.contracts drop constraint contracts_module_check;
alter table licensing.contracts add constraint contracts_module_check check(module in ('room','light','substrate','calendar','real_estate'));
create schema real_estate;
revoke all on schema real_estate from public,anon,authenticated;
grant usage on schema real_estate to authenticated;

create table public.re_properties (
 id uuid primary key default gen_random_uuid(), tenant uuid not null references licensing.tenants,
 title text not null check(length(trim(title)) between 1 and 120),
 city text not null check(length(trim(city)) between 1 and 100),
 kind text not null check(kind in ('Wohnung','Haus','Gewerbe','Grundstück')),
 offer text not null check(offer in ('Kauf','Miete')),
 price numeric(12,2) not null check(price>=0), area numeric(10,2) not null check(area>0),
 rooms numeric(5,1) check(rooms>=0),
 description text not null default '' check(length(description)<=5000),
 status text not null default 'draft' check(status in ('draft','shared','archived')),
 meta_description text generated always as (left(title || ' – ' || kind || ' zum ' || offer || ' in ' || city || '. ' || description,155)) stored,
 unique(tenant,id)
);
create table public.re_clients (
 id uuid primary key default gen_random_uuid(), tenant uuid not null references licensing.tenants,
 account uuid references auth.users on delete set null,
 name text not null check(length(trim(name)) between 1 and 120),
 email text not null default '' check(length(email)<=254),
 stage text not null default 'new' check(stage in ('new','contacted','qualified','closed')),
 unique(tenant,id), unique(tenant,account)
);
create table public.re_assignments (
 tenant uuid not null, client uuid not null, property uuid not null,
 active boolean not null default true,
 primary key(tenant,client,property),
 foreign key(tenant,client) references public.re_clients(tenant,id),
 foreign key(tenant,property) references public.re_properties(tenant,id)
);
create table public.re_viewings (
 id uuid primary key default gen_random_uuid(), tenant uuid not null, client uuid not null, property uuid not null,
 starts timestamptz not null, note text not null default '' check(length(note)<=1000),
 status text not null default 'requested' check(status in ('requested','confirmed','declined','cancelled')),
 foreign key(tenant,client,property) references public.re_assignments(tenant,client,property)
);
create unique index re_confirmed_slot on public.re_viewings(tenant,property,starts) where status='confirmed';
create index re_props_tenant on public.re_properties(tenant);
create index re_clients_account on public.re_clients(account);
create index re_assign_property on public.re_assignments(tenant,property);
create index re_viewings_client on public.re_viewings(tenant,client,starts);
create table public.re_audit (
 id uuid primary key default gen_random_uuid(), tenant uuid not null references licensing.tenants,
 actor uuid, at timestamptz not null default now(), entity text not null, action text not null, record_id uuid
);
create index re_audit_tenant on public.re_audit(tenant,at desc);
-- Non-exposed helpers; check current account and active entitlement on every request.
create function real_estate.entitled(org uuid) returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(select from auth.users u where u.id=auth.uid()
  and u.email_confirmed_at is not null and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now()))
 and exists(select from licensing.contracts c where c.tenant=org and c.module='real_estate'
 and c.status='active' and c.enabled and (now() at time zone 'UTC')::date>=c.starts and (now() at time zone 'UTC')::date<c.ends)
$$;
create function real_estate.staff(org uuid, write_access boolean default false) returns boolean language sql stable security definer set search_path='' as $$
 select real_estate.entitled(org) and coalesce(licensing.my_role(org) in ('owner','admin') or (not write_access and licensing.my_role(org)='viewer'),false)
$$;
create function real_estate.own_client(org uuid, customer uuid) returns boolean language sql stable security definer set search_path='' as $$
 select real_estate.entitled(org) and exists(select from public.re_clients c where c.tenant=org and c.id=customer and c.account=auth.uid())
$$;
create function real_estate.shared(org uuid, object_id uuid) returns boolean language sql stable security definer set search_path='' as $$
 select real_estate.entitled(org) and exists(select from public.re_assignments a join public.re_clients c on (c.tenant,c.id)=(a.tenant,a.client)
 join public.re_properties p on (p.tenant,p.id)=(a.tenant,a.property)
 where a.tenant=org and a.property=object_id and a.active and c.account=auth.uid() and p.status='shared')
$$;
create function real_estate.workspaces() returns table(tenant uuid,name text,color text,role text,client uuid) language sql stable security definer set search_path='' as $$
 select t.id,t.name,t.color,licensing.my_role(t.id),null::uuid from licensing.tenants t where real_estate.staff(t.id)
 union all
 select t.id,t.name,t.color,'client',c.id from licensing.tenants t join public.re_clients c on c.tenant=t.id
 where c.account=auth.uid() and real_estate.entitled(t.id) and not real_estate.staff(t.id)
$$;
create function public.modularium_real_estate_workspaces() returns table(tenant uuid,name text,color text,role text,client uuid)
 language sql stable security invoker set search_path='' as $$select * from real_estate.workspaces()$$;
create function real_estate.audit() returns trigger language plpgsql security definer set search_path='' as $$
 declare v jsonb=case when tg_op='DELETE' then to_jsonb(old) else to_jsonb(new) end;
 begin insert into public.re_audit(tenant,actor,entity,action,record_id)
 values((v->>'tenant')::uuid,auth.uid(),tg_table_name,tg_op,(v->>'id')::uuid); return null; end
$$;
do $$
declare t text;
begin
 foreach t in array array['re_properties','re_clients','re_assignments','re_viewings','re_audit'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated',t);
  execute format('grant select on public.%I to authenticated',t);
  if t<>'re_audit' then
   execute format('create trigger re_log after insert or update or delete on public.%I for each row execute function real_estate.audit()',t);
   execute format('create policy staff_read on public.%I for select to authenticated using(real_estate.staff(tenant))',t);
   execute format('create policy staff_insert on public.%I for insert to authenticated with check(real_estate.staff(tenant,true))',t);
   execute format('create policy staff_update on public.%I for update to authenticated using(real_estate.staff(tenant,true)) with check(real_estate.staff(tenant,true))',t);
  end if;
 end loop;
end $$;
-- Tenant and primary keys cannot be reassigned, including by users with multiple memberships.
grant insert(tenant,title,city,kind,offer,price,area,rooms,description,status), update(title,city,kind,offer,price,area,rooms,description,status) on public.re_properties to authenticated;
grant insert(tenant,account,name,email,stage),update(account,name,email,stage) on public.re_clients to authenticated;
grant insert(tenant,client,property),update(active) on public.re_assignments to authenticated;
grant insert(tenant,client,property,starts,note,status),update(status) on public.re_viewings to authenticated;
create policy client_read on public.re_clients for select to authenticated using(real_estate.own_client(tenant,id));
create policy client_read on public.re_properties for select to authenticated using(status='shared' and real_estate.shared(tenant,id));
create policy client_read on public.re_assignments for select to authenticated using(active and real_estate.own_client(tenant,client) and real_estate.shared(tenant,property));
create policy client_read on public.re_viewings for select to authenticated using(real_estate.own_client(tenant,client));
create policy client_request on public.re_viewings for insert to authenticated with check(
 status='requested' and starts>now() and real_estate.own_client(tenant,client)
 and real_estate.shared(tenant,property));
create policy owner_audit on public.re_audit for select to authenticated using(real_estate.staff(tenant,true));
revoke execute on all functions in schema real_estate from public,anon,authenticated;
grant execute on function real_estate.staff(uuid,boolean),real_estate.own_client(uuid,uuid),real_estate.shared(uuid,uuid),real_estate.workspaces() to authenticated;
revoke execute on function public.modularium_real_estate_workspaces() from public,anon;
grant execute on function public.modularium_real_estate_workspaces() to authenticated;
-- Demo organization without login membership, real contacts or charges.
with org as (insert into licensing.tenants(name,color) values('Modularium Immobilien · DEMO','#187461') returning id),
contract as (insert into licensing.contracts(tenant,reference,terms,module,domain,starts,ends,status,enabled,cadence,cents)
 select id,'REAL-ESTATE-DEMO','Fiktiver Demomandant, keine Abrechnung.','real_estate','modularium.io',current_date,current_date+365,'active',true,'once',0 from org)
insert into public.re_properties(tenant,title,city,kind,offer,price,area,rooms,description,status)
select id,'Musterwohnung am Stadtpark','Musterstadt','Wohnung','Kauf',325000,88,3,'Fiktives Demobeispiel; kein reales Immobilienangebot.','shared' from org;
