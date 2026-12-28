-- Apply only with MFA-enabled portal. Existing billing and contracts are unchanged.
alter function licensing.portal(uuid,text,jsonb) rename to portal_internal;
revoke all on function licensing.portal_internal(uuid,text,jsonb) from public,anon,authenticated;
create function licensing.portal(org uuid,op text,payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or (auth.jwt()->>'aal') is distinct from 'aal2' then raise insufficient_privilege; end if;
 return licensing.portal_internal(org,op,payload);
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