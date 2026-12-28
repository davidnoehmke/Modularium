-- Operator-only provisioning. Clients never receive a service key.
create function licensing.onboard(company text, owner_account uuid)
returns uuid language plpgsql security invoker set search_path='' as $$
declare org uuid;
begin
 if not exists(select from auth.users where id=owner_account and email_confirmed_at is not null and deleted_at is null) then
 raise exception 'Verified account required';
 end if;
 insert into licensing.tenants(name) values(trim(company)) returning id into org;
 insert into licensing.members values(org,owner_account,'owner');
 return org;
end $$;
create function licensing.contract_state(agreement uuid, next_state text)
returns void language plpgsql security invoker set search_path='' as $$
declare c licensing.contracts; today date:=(now() at time zone 'UTC')::date;
begin
 select * into strict c from licensing.contracts where id=agreement for update;
 if not ((c.status in ('draft','paused') and next_state='active' and c.ends>today)
 or (c.status='active' and next_state='paused')
 or (c.status<>'revoked' and next_state='revoked')) then raise exception 'Invalid transition';end if;
 if c.status='draft' and next_state='active' and c.starts<today then raise exception 'No backdated activation';end if;
 update licensing.contracts set status=next_state,enabled=false where id=agreement;
 if next_state='active' then perform licensing.bill();end if;
end $$;
revoke all on function licensing.onboard(text,uuid),licensing.contract_state(uuid,text) from public,anon,authenticated;
