-- Disposable fixture. Run with a postgres maintenance connection; always roll back.
begin;
insert into auth.users(id,aud,role,email,email_confirmed_at) values
 ('f1111111-1111-4111-8111-111111111111','authenticated','authenticated','re-owner-test@example.invalid',now()),
 ('f2222222-2222-4222-8222-222222222222','authenticated','authenticated','re-client-test@example.invalid',now()),
 ('f3333333-3333-4333-8333-333333333333','authenticated','authenticated','re-viewer-test@example.invalid',now());
insert into licensing.tenants(id,name) values ('a1111111-1111-4111-8111-111111111111','TEST A'),('a2222222-2222-4222-8222-222222222222','TEST B');
insert into licensing.members values ('a1111111-1111-4111-8111-111111111111','f1111111-1111-4111-8111-111111111111','owner'),('a1111111-1111-4111-8111-111111111111','f3333333-3333-4333-8333-333333333333','viewer');
insert into licensing.contracts(tenant,reference,terms,module,domain,starts,ends,status,enabled,cadence,cents)
select id,'RLS-TEST-'||id,'Test only','real_estate','modularium.io',current_date-1,current_date+1,'active',true,'once',0 from licensing.tenants where name in ('TEST A','TEST B');
insert into public.re_properties(id,tenant,title,city,kind,offer,price,area,status) values
 ('b1111111-1111-4111-8111-111111111111','a1111111-1111-4111-8111-111111111111','Visible','Test','Wohnung','Kauf',100,50,'shared'),
 ('b2222222-2222-4222-8222-222222222222','a2222222-2222-4222-8222-222222222222','Other tenant','Test','Wohnung','Kauf',100,50,'shared'),
 ('b3333333-3333-4333-8333-333333333333','a1111111-1111-4111-8111-111111111111','Private','Test','Wohnung','Kauf',100,50,'draft');
insert into public.re_clients(id,tenant,account,name) values
 ('c1111111-1111-4111-8111-111111111111','a1111111-1111-4111-8111-111111111111','f2222222-2222-4222-8222-222222222222','Client'),
 ('c2222222-2222-4222-8222-222222222222','a2222222-2222-4222-8222-222222222222',null,'Other');
insert into public.re_assignments(tenant,client,property) values
 ('a1111111-1111-4111-8111-111111111111','c1111111-1111-4111-8111-111111111111','b1111111-1111-4111-8111-111111111111'),
 ('a1111111-1111-4111-8111-111111111111','c1111111-1111-4111-8111-111111111111','b3333333-3333-4333-8333-333333333333');
set local role authenticated;
select set_config('request.jwt.claim.sub','f1111111-1111-4111-8111-111111111111',true);
do $$ begin
 if (select count(*) from public.re_properties)<>2 then raise exception 'owner isolation'; end if;
 if (select count(*) from public.modularium_real_estate_workspaces())<>1 then raise exception 'owner workspace'; end if;
 update public.re_properties set title='Updated' where id='b1111111-1111-4111-8111-111111111111';
 if not found then raise exception 'owner update'; end if;
 update public.re_properties set title='Forbidden' where id='b2222222-2222-4222-8222-222222222222';
 if found then raise exception 'cross tenant update'; end if;
 begin
  insert into public.re_properties(tenant,title,city,kind,offer,price,area) values ('a2222222-2222-4222-8222-222222222222','Forbidden','Test','Haus','Kauf',1,1);
  raise exception 'cross tenant insert allowed';
 exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','f2222222-2222-4222-8222-222222222222',true);
do $$ begin
 if (select count(*) from public.re_properties)<>1 then raise exception 'client isolation'; end if;
 if (select count(*) from public.re_clients)<>1 then raise exception 'CRM isolation'; end if;
 if (select role from public.modularium_real_estate_workspaces())<>'client' then raise exception 'client role'; end if;
 if (select count(*) from public.re_audit)<>0 then raise exception 'audit leak'; end if;
 insert into public.re_viewings(tenant,client,property,starts) values ('a1111111-1111-4111-8111-111111111111','c1111111-1111-4111-8111-111111111111','b1111111-1111-4111-8111-111111111111',now()+interval '1 day');
 update public.re_viewings set status='confirmed';
 if found then raise exception 'client confirmation allowed'; end if;
 begin
 insert into public.re_viewings(tenant,client,property,starts,status) values ('a1111111-1111-4111-8111-111111111111','c1111111-1111-4111-8111-111111111111','b1111111-1111-4111-8111-111111111111',now()+interval '1 day','confirmed');
 raise exception 'client inserted confirmation';
 exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','f3333333-3333-4333-8333-333333333333',true);
do $$ begin
 if (select count(*) from public.re_properties)<>2 then raise exception 'viewer read'; end if;
 update public.re_properties set title='Forbidden';
 if found then raise exception 'viewer update'; end if;
end $$;
reset role;
update licensing.contracts set enabled=false where reference like 'RLS-TEST-%';
set local role authenticated;
select set_config('request.jwt.claim.sub','f1111111-1111-4111-8111-111111111111',true);
do $$ begin
 if (select count(*) from public.re_properties)<>0 then raise exception 'expired entitlement'; end if;
end $$;
reset role;
do $$ begin
 if has_table_privilege('anon','public.re_properties','SELECT') or has_function_privilege('anon','public.modularium_real_estate_workspaces()','EXECUTE') then raise exception 'anon grants'; end if;
end $$;
rollback;
select 'real_estate_rls_passed' as result;
