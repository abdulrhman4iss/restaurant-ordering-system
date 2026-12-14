-- Order privacy: customers track by unguessable id through the server
-- gateway (service role). The anon key must NOT read or insert orders
-- directly, otherwise anyone with the public key can list every
-- customer's name/phone/address.
drop policy if exists "public read orders" on public.orders;
drop policy if exists "public create orders" on public.orders;
revoke select, insert on public.orders from anon;
-- Image bucket: raster images only (no SVG -> no stored XSS), 5MB cap.
update storage.buckets
  set file_size_limit = 5242880,
      allowed_mime_types = array['image/png','image/jpeg','image/webp','image/gif']
  where id = 'menu-images';
