-- UES-360 D-06 and D-07 (2026-12-21). Policy changes only; no rows or files are touched.
-- NOT YET APPLIED: the DAWG Supabase project was not reachable when this was written. Apply it with the usual
-- migration process, then check that the storefront still shows product, hero and collection images.
--
-- D-06: anyone holding the public key could read every active discount code. Codes are now readable by staff only;
--       a future checkout validates a code on the server instead of the browser reading the list.
drop policy if exists "read active discounts or staff" on public.discounts;
drop policy if exists "staff read discounts" on public.discounts;
create policy "staff read discounts" on public.discounts for select to authenticated
using (exists (select 1 from public.staff_roles sr where sr.user_id = (select auth.uid()) and sr.role in ('owner','admin','manager')));

-- D-07: the three public buckets also let anyone LIST their contents, exposing unreleased product and campaign media.
--       Public buckets are served by URL without any SELECT policy, so the storefront is unaffected; listing (and the
--       read that an upsert needs) is kept for staff.
drop policy if exists "public read DAWG product media" on storage.objects;
drop policy if exists "public read DAWG hero media" on storage.objects;
drop policy if exists "public read DAWG collection art" on storage.objects;
drop policy if exists "staff read DAWG public media" on storage.objects;
create policy "staff read DAWG public media" on storage.objects for select to authenticated
using (bucket_id in ('product-media', 'dawg-hero-public', 'collection-art-media')
       and exists (select 1 from public.staff_roles sr where sr.user_id = (select auth.uid()) and sr.role in ('owner','admin','manager')));
