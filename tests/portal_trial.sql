begin;
do $$
declare u uuid:=gen_random_uuid(); v uuid:=gen_random_uuid(); ticket text; a jsonb;
begin
 insert into auth.users(id,email_confirmed_at) values(u,now()),(v,now());
 perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'aal','aal1')::text,true);
 begin perform public.modularium_portal(null,'list');raise exception 'aal1';exception when insufficient_privilege then null;end;
 begin perform public.modularium_trial('issue');raise exception 'aal1 trial';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'aal','aal2')::text,true);
 perform public.modularium_portal(null,'list');
 ticket:=public.modularium_trial('issue')->>'ticket';
 perform set_config('request.jwt.claims',jsonb_build_object('sub',v,'aal','aal2')::text,true);
 perform public.modularium_trial('issue');
 begin perform public.modularium_trial('activate',jsonb_build_object('ticket',ticket));raise exception 'foreign';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'aal','aal2')::text,true);
 perform public.modularium_trial('activate',jsonb_build_object('ticket',ticket));
 begin perform public.modularium_trial('activate',jsonb_build_object('ticket',ticket));raise exception 'replay';exception when insufficient_privilege then null;end;
 for i in 1..5 loop a:=public.modularium_trial('add','{"title":"Test","cents":99}');end loop;
 if jsonb_array_length(a->'products') is distinct from 5 then raise exception 'count';end if;
 begin perform public.modularium_trial('add','{"title":"Test","cents":99}');raise exception 'six';exception when raise_exception then if sqlerrm<>'invalid product or limit' then raise;end if;end;
 update licensing.product_trials set ends_at=now()-interval '1 minute' where account=u;
 if public.modularium_trial('issue')->>'state' is distinct from 'expired' then raise exception 'expiry';end if;
end $$;
rollback;
