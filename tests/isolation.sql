begin;
do $$
declare
 a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); u uuid:=gen_random_uuid(); v uuid:=gen_random_uuid();
 c uuid:=gen_random_uuid(); d date:=(now() at time zone 'UTC')::date;
begin
 insert into auth.users(id,email,email_confirmed_at) values(u,u||'@example.invalid',now()),(v,v||'@example.invalid',now());
 a:=licensing.onboard('Test A',u); b:=licensing.onboard('Test B',v);
 insert into licensing.contracts(id,tenant,reference,terms,module,domain,starts,ends,status,enabled,cadence,cents)
 values(c,a,c::text,'Test','room','a.invalid',d,d+30,'draft',false,'once',29900),
 (gen_random_uuid(),b,b::text,'Test','light','b.invalid',d,d+60,'active',true,'monthly',100),
 (gen_random_uuid(),a,a::text,'Test','light','a.invalid',d-30,d,'active',true,'monthly',100);
 perform licensing.contract_state(c,'active');
 perform licensing.bill(); perform licensing.bill();
 if (select count(*) from licensing.charges where tenant in (a,b))<>2 then raise exception 'billing'; end if;
 if has_function_privilege('anon','public.modularium_portal(uuid,text,jsonb)','execute') then raise exception 'anonymous'; end if;
 perform set_config('request.jwt.claim.sub',u::text,true);
 set local role authenticated;
 if (select count(*) from licensing.tenants)<>1 or jsonb_array_length(public.modularium_portal(null,'list'))<>1 then raise exception 'rls'; end if;
 if has_function_privilege('authenticated','licensing.contract_state(uuid,text)','execute') then raise exception 'operator permission';end if;
 perform public.modularium_portal(a,'toggle',jsonb_build_object('id',c,'enabled',true));
 perform public.modularium_portal(a,'brand','{"name":"Firma A","color":"#000000"}');
 if public.modularium_entitled(a,'room','a.invalid') is not true or public.modularium_entitled(a,'light','a.invalid') or public.modularium_entitled(a,'room','other.invalid') or public.modularium_entitled(b,'light','b.invalid') then raise exception 'entitlements'; end if;
 begin perform public.modularium_portal(b,'read');raise exception 'foreign read';exception when insufficient_privilege then null;end;
 begin perform public.modularium_portal(b,'brand','{"name":"bad","color":"#000000"}');raise exception 'foreign write';exception when insufficient_privilege then null;end;
 begin update licensing.contracts set cents=0;raise exception 'direct write';exception when insufficient_privilege then null;end;
 perform public.modularium_portal(a,'toggle',jsonb_build_object('id',c,'enabled',false));
 if public.modularium_entitled(a,'room','a.invalid') then raise exception 'disable';end if;
 perform public.modularium_portal(a,'member',jsonb_build_object('account',v,'role','viewer'));
 perform set_config('request.jwt.claim.sub',v::text,true);
 if public.modularium_portal(a,'read')->'charges' is distinct from 'null'::jsonb then raise exception 'finance';end if;
 begin perform public.modularium_portal(a,'toggle',jsonb_build_object('id',c,'enabled',true));raise exception 'viewer write';exception when insufficient_privilege then null;end;
 reset role;
 if not exists(select from licensing.events where tenant=a and actor=u and kind='contracts.UPDATE') then raise exception 'audit';end if;
end $$;
select 'isolation, billing, roles and expiry passed' as checks;
rollback;
