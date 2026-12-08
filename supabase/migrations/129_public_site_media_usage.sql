-- 129 — How much room a property's public-site files take.
--
-- Each plan allows a number of library photos and a number of MB for all the
-- property's public-site files (photos, top photo, logo, share image). The
-- upload checks the MB against what Storage really holds under the property's
-- folder (<tenant id>/...), so files replaced by newer ones count too and no
-- upload path can go around the limit.
--
-- Read by the server only (service role): one row with the number of files and
-- their bytes.

create or replace function public.public_site_media_usage(p_tenant_id uuid)
returns table (files bigint, bytes bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select
    count(*)::bigint as files,
    coalesce(sum((o.metadata ->> 'size')::bigint), 0)::bigint as bytes
  from storage.objects o
  where o.bucket_id = 'public-site-media'
    and o.name like p_tenant_id::text || '/%';
$$;

revoke all on function public.public_site_media_usage(uuid) from public;
revoke all on function public.public_site_media_usage(uuid) from anon, authenticated;
grant execute on function public.public_site_media_usage(uuid) to service_role;

comment on function public.public_site_media_usage(uuid) is
  'Fișierele site-ului public ale unei pensiuni: câte sunt și câți octeți ocupă (limita planului).';
