-- Behaviour check for 20261221120000 (CI/local only). Anonymous and ordinary users cannot read discount codes or list
-- public media; staff can.
\set ON_ERROR_STOP on
insert into auth.users(id,email) values ('00000000-0000-0000-0000-0000000000a1','staff@x'),('00000000-0000-0000-0000-0000000000b2','user@x');
insert into public.staff_roles(user_id, role) values ('00000000-0000-0000-0000-0000000000a1','owner');
insert into public.discounts(code, discount_type, amount, active) values ('VIP50', 'percentage', 50, true);
insert into storage.objects(bucket_id,name) values ('product-media','drafts/unreleased.jpg');
grant usage on schema public, storage to anon, authenticated;
-- Supabase grants these by default; RLS decides what each role sees.
grant select on public.discounts, public.staff_roles, storage.objects to anon, authenticated;
do $$ declare n int; begin
  set local role anon;
  select count(*) into n from public.discounts; if n <> 0 then raise exception 'anon read % discount codes', n; end if;
  select count(*) into n from storage.objects; if n <> 0 then raise exception 'anon listed % objects', n; end if;
  reset role;
  perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b2', true); set local role authenticated;
  select count(*) into n from public.discounts; if n <> 0 then raise exception 'customer read % discount codes', n; end if;
  select count(*) into n from storage.objects; if n <> 0 then raise exception 'customer listed % objects', n; end if;
  reset role;
  perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a1', true); set local role authenticated;
  select count(*) into n from public.discounts; if n <> 1 then raise exception 'staff saw % discount codes', n; end if;
  select count(*) into n from storage.objects; if n <> 1 then raise exception 'staff listed % objects', n; end if;
  reset role;
end $$;
select 'close_listing: ok';
