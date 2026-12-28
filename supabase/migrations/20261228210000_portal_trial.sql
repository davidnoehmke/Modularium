create table licensing.access_controls(
 tenant uuid not null,account uuid not null,locked boolean not null,after_time timestamptz not null,
 primary key(tenant,account),foreign key(tenant,account) references licensing.members(tenant,account) on delete cascade
);
alter table licensing.access_controls enable row level security;
revoke all on licensing.access_controls from public,anon,authenticated;

create function licensing.session_ok(org uuid) returns boolean language sql stable security definer set search_path='' as $$
 select (auth.jwt()->>'aal')='aal2' and exists(
 select from auth.sessions s join auth.users u on u.id=s.user_id
 join auth.mfa_factors f on f.user_id=s.user_id and f.id=s.factor_id
 left join licensing.access_controls c on c.tenant=org and c.account=s.user_id
 where s.user_id=auth.uid() and s.id=(auth.jwt()->>'session_id')::uuid
 and s.aal='aal2' and f.factor_type='totp' and f.status='verified'
 and u.email_confirmed_at is not null and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now())
 and s.created_at>now()-interval '1 hour' and (s.not_after is null or s.not_after>now())
 and (c.account is null or (not c.locked and s.created_at>c.after_time)))
$$;
revoke all on function licensing.session_ok(uuid) from public,anon,authenticated;
create or replace function licensing.my_role(org uuid) returns text language sql stable security definer set search_path='' as $$
 select m.role from licensing.members m join auth.users u on u.id=m.account
 where m.tenant=org and m.account=auth.uid() and u.email_confirmed_at is not null
 and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now())
 and licensing.session_ok(org)
$$;
create or replace function real_estate.entitled(org uuid) returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(select from auth.users u where u.id=auth.uid()
  and u.email_confirmed_at is not null and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now()))
 and exists(select from licensing.contracts c where c.tenant=org and c.module='real_estate'
 and c.status='active' and c.enabled and (now() at time zone 'UTC')::date>=c.starts and (now() at time zone 'UTC')::date<c.ends)
 and licensing.session_ok(org)
$$;
create function public.modularium_health() returns boolean language sql stable security invoker set search_path='' as $$
 select true
$$;
revoke all on function public.modularium_health() from public;
grant execute on function public.modularium_health() to anon,authenticated;
-- Apply only with MFA-enabled portal. Existing billing and contracts are unchanged.
alter function licensing.portal(uuid,text,jsonb) rename to portal_internal;
revoke all on function licensing.portal_internal(uuid,text,jsonb) from public,anon,authenticated;
create function licensing.portal(org uuid,op text,payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare target uuid; actor_role text; member_role text; response jsonb;
begin
 if licensing.session_ok(org) is not true then raise insufficient_privilege; end if;
 if auth.uid() is null or (auth.jwt()->>'aal') is distinct from 'aal2' then raise insufficient_privilege; end if;
 if op in ('lock','unlock','reauth') then
 perform 1 from licensing.tenants where id=org for update;
 actor_role:=licensing.my_role(org);
 target:=(payload->>'account')::uuid;
 select role into member_role from licensing.members where tenant=org and account=target for update;
 if target=auth.uid() or member_role is null or member_role='owner'
 or actor_role is null or actor_role not in ('owner','admin')
 or (actor_role='admin' and member_role='admin') then raise insufficient_privilege; end if;
 insert into licensing.access_controls values(org,target,op='lock',clock_timestamp())
 on conflict(tenant,account) do update set locked=case when op='reauth' then licensing.access_controls.locked else excluded.locked end, after_time=excluded.after_time;
 insert into licensing.events(tenant,actor,kind,current_value) values(org,auth.uid(),'access.'||op,jsonb_build_object('account',target));
 op:='read';
 end if;
 response:=licensing.portal_internal(org,op,payload);
 if op<>'list' and licensing.my_role(org) in ('owner','admin') then
 response:=response||jsonb_build_object('locked',coalesce((select jsonb_agg(account) from licensing.access_controls where tenant=org and locked),'[]'::jsonb));
 end if;
 return response;
end $$;
revoke all on function licensing.portal(uuid,text,jsonb) from public,anon;
grant execute on function licensing.portal(uuid,text,jsonb) to authenticated;
create table licensing.product_trials(
 account uuid primary key references auth.users(id) on delete cascade,
 ticket uuid unique default gen_random_uuid(),
 ends_at timestamptz,
 products jsonb not null default '[]' check(jsonb_typeof(products)='array' and jsonb_array_length(products)<=5),
 check((ticket is null)=(ends_at is not null))
);
alter table licensing.product_trials enable row level security;
revoke all on licensing.product_trials from public,anon,authenticated;
create function public.modularium_trial(op text,payload jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); t licensing.product_trials; title text; cents integer;
begin
 if licensing.session_ok(null) is not true then raise insufficient_privilege; end if;
 if (auth.jwt()->>'aal') is distinct from 'aal2' or not exists(select 1 from auth.users where id=u and email_confirmed_at is not null and deleted_at is null and (banned_until is null or banned_until<=now())) then raise insufficient_privilege; end if;
 if op='issue' then insert into licensing.product_trials(account) values(u) on conflict do nothing; end if;
 select * into t from licensing.product_trials where account=u for update;
 if not found then return jsonb_build_object('state','new'); end if;
 if op='activate' then
 if t.ticket is null or t.ticket::text is distinct from payload->>'ticket' then raise insufficient_privilege; end if;
 update licensing.product_trials set ticket=null,ends_at=clock_timestamp()+interval '24 hours' where account=u returning * into t;
 end if;
 if t.ends_at is null then return jsonb_build_object('state','pending','ticket',t.ticket); end if;
 if t.ends_at<=clock_timestamp() then
 update licensing.product_trials set products='[]' where account=u and products<>'[]';
 return jsonb_build_object('state','expired');
 end if;
 if op='add' then
 title:=trim(payload->>'title'); cents:=(payload->>'cents')::integer;
 if title is null or length(title) not between 1 and 90 or cents is null or cents not between 0 and 99999999 or jsonb_array_length(t.products)>=5 then raise exception 'invalid product or limit'; end if;
 update licensing.product_trials set products=products||jsonb_build_array(jsonb_build_object('title',title,'cents',cents)) where account=u returning * into t;
 end if;
 return jsonb_build_object('state','active','ends',t.ends_at,'products',t.products);
end $$;
revoke all on function public.modularium_trial(text,jsonb) from public,anon;
grant execute on function public.modularium_trial(text,jsonb) to authenticated;
-- Retain the used entitlement marker, remove expired product data hourly.
select cron.schedule('modularium-trial-expiry','23 * * * *',$job$
 update licensing.product_trials set products='[]' where ends_at<=now() and products<>'[]'
$job$);