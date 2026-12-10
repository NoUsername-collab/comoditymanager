-- 127 — A site's main language and the languages it is offered in.
--
-- Until now every site was in Romanian, English and Bulgarian at once, and the
-- operator wrote each language in the same screens. A site now has one main
-- language (primary_locale), the one the operator writes in, and the languages
-- visitors can pick (locales, the main one included). A language left out is
-- not offered: its texts stay stored, so adding it back brings them back.
--
-- Sites saved before this keep all three languages and Romanian as the main
-- one, so nothing changes for their visitors; a new site starts in Romanian only.

alter table public.public_site_settings
  add column if not exists primary_locale text not null default 'ro',
  add column if not exists locales text[] not null default array['ro', 'en', 'bg']::text[];

alter table public.public_site_settings
  alter column locales set default array['ro']::text[];

alter table public.public_site_settings
  drop constraint if exists public_site_settings_locales_check;
alter table public.public_site_settings
  add constraint public_site_settings_locales_check check (
    primary_locale in ('ro', 'en', 'bg')
    and cardinality(locales) between 1 and 3
    and locales <@ array['ro', 'en', 'bg']::text[]
    and primary_locale = any(locales)
  );

comment on column public.public_site_settings.primary_locale is
  'Limba în care scrie proprietarul; ce lipsește în celelalte limbi se arată în ea.';
comment on column public.public_site_settings.locales is
  'Limbile oferite vizitatorilor, inclusiv cea principală.';

-- ── Saving: as in 118, with the two language fields ──

drop function if exists public.upsert_public_site_settings_atomic(
  uuid, text, text, boolean, boolean, text, boolean, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb, integer, jsonb, jsonb
);

create or replace function public.upsert_public_site_settings_atomic(
  p_tenant_id uuid,
  p_template_id text,
  p_theme_id text,
  p_published boolean,
  p_booking_enabled boolean,
  p_booking_nav_position text,
  p_use_primary_contact boolean,
  p_hero jsonb,
  p_contact jsonb,
  p_seo jsonb,
  p_booking_notice jsonb,
  p_chrome jsonb,
  p_pages jsonb,
  p_sections jsonb,
  -- Version the editor loaded; null when nothing was saved yet.
  p_expected_version integer,
  p_untranslated_copy jsonb,
  -- The site's own pages, each with its id (made by the editor for a new one).
  p_site_pages jsonb,
  -- The language the operator writes in, and the languages visitors can pick.
  p_primary_locale text,
  p_locales text[]
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sections jsonb := coalesce(p_sections, '[]'::jsonb);
  v_site_pages jsonb := coalesce(p_site_pages, '[]'::jsonb);
  v_section jsonb;
  v_page jsonb;
  v_index int := 0;
  v_current int;
  v_version int;
  v_ids uuid[];
  v_page_ids uuid[];
begin
  if not public.is_service_role() then
    raise exception 'forbidden';
  end if;

  select version into v_current
  from public.public_site_settings
  where tenant_id = p_tenant_id
  for update;

  if found then
    if p_expected_version is distinct from v_current then
      raise exception 'public_site.version_conflict';
    end if;

    update public.public_site_settings set
      template_id = p_template_id,
      theme_id = p_theme_id,
      published = p_published,
      booking_enabled = p_booking_enabled,
      booking_nav_position = p_booking_nav_position,
      use_primary_contact = coalesce(p_use_primary_contact, true),
      hero = coalesce(p_hero, '{}'::jsonb),
      contact = coalesce(p_contact, '{}'::jsonb),
      seo = coalesce(p_seo, '{}'::jsonb),
      booking_notice = coalesce(p_booking_notice, '{}'::jsonb),
      chrome = coalesce(p_chrome, '{}'::jsonb),
      pages = coalesce(p_pages, '{}'::jsonb),
      untranslated_copy = coalesce(p_untranslated_copy, '{}'::jsonb),
      primary_locale = p_primary_locale,
      locales = p_locales,
      version = v_current + 1,
      updated_at = now()
    where tenant_id = p_tenant_id
    returning version into v_version;
  else
    if p_expected_version is not null then
      raise exception 'public_site.version_conflict';
    end if;

    insert into public.public_site_settings (
      tenant_id,
      template_id,
      theme_id,
      published,
      booking_enabled,
      booking_nav_position,
      use_primary_contact,
      hero,
      contact,
      seo,
      booking_notice,
      chrome,
      pages,
      untranslated_copy,
      primary_locale,
      locales,
      version
    )
    values (
      p_tenant_id,
      p_template_id,
      p_theme_id,
      p_published,
      p_booking_enabled,
      p_booking_nav_position,
      coalesce(p_use_primary_contact, true),
      coalesce(p_hero, '{}'::jsonb),
      coalesce(p_contact, '{}'::jsonb),
      coalesce(p_seo, '{}'::jsonb),
      coalesce(p_booking_notice, '{}'::jsonb),
      coalesce(p_chrome, '{}'::jsonb),
      coalesce(p_pages, '{}'::jsonb),
      coalesce(p_untranslated_copy, '{}'::jsonb),
      p_primary_locale,
      p_locales,
      1
    )
    on conflict (tenant_id) do nothing
    returning version into v_version;

    -- Someone else created the row between our read and our insert.
    if v_version is null then
      raise exception 'public_site.version_conflict';
    end if;
  end if;

  -- ── Pages ──
  select coalesce(array_agg((value ->> 'id')::uuid), '{}')
  into v_page_ids
  from jsonb_array_elements(v_site_pages);

  if exists (
    select 1 from public.public_site_pages
    where id = any(v_page_ids) and tenant_id <> p_tenant_id
  ) then
    raise exception 'forbidden';
  end if;

  -- A page taken away takes its sections with it.
  delete from public.public_site_pages
  where tenant_id = p_tenant_id
    and not (id = any(v_page_ids));

  -- Slugs may swap between pages in one save: park them first.
  update public.public_site_pages
  set slug = 'x-' || replace(id::text, '-', '')
  where tenant_id = p_tenant_id;

  v_index := 0;
  for v_page in select value from jsonb_array_elements(v_site_pages)
  loop
    insert into public.public_site_pages (
      id, tenant_id, slug, title, lead, seo_description, image_url, visible, sort_order
    )
    values (
      (v_page ->> 'id')::uuid,
      p_tenant_id,
      v_page ->> 'slug',
      coalesce(v_page -> 'title', '{}'::jsonb),
      coalesce(v_page -> 'lead', '{}'::jsonb),
      coalesce(v_page -> 'seo_description', '{}'::jsonb),
      nullif(v_page ->> 'image_url', ''),
      coalesce((v_page ->> 'visible')::boolean, true),
      coalesce((v_page ->> 'sort_order')::int, v_index * 10)
    )
    on conflict (id) do update set
      slug = excluded.slug,
      title = excluded.title,
      lead = excluded.lead,
      seo_description = excluded.seo_description,
      image_url = excluded.image_url,
      visible = excluded.visible,
      sort_order = excluded.sort_order,
      updated_at = now();
    v_index := v_index + 1;
  end loop;

  -- ── Sections ──
  select coalesce(array_agg((value ->> 'id')::uuid), '{}')
  into v_ids
  from jsonb_array_elements(v_sections)
  where nullif(value ->> 'id', '') is not null;

  if exists (
    select 1 from public.public_site_sections
    where id = any(v_ids) and tenant_id <> p_tenant_id
  ) then
    raise exception 'forbidden';
  end if;

  if exists (
    select 1 from jsonb_array_elements(v_sections) as section
    where nullif(section.value ->> 'page_id', '') is not null
      and not ((section.value ->> 'page_id')::uuid = any(v_page_ids))
  ) then
    raise exception 'forbidden';
  end if;

  delete from public.public_site_sections
  where tenant_id = p_tenant_id
    and not (id = any(v_ids));

  v_index := 0;
  for v_section in select value from jsonb_array_elements(v_sections)
  loop
    insert into public.public_site_sections (
      id,
      tenant_id,
      page_id,
      section_type,
      sort_order,
      visible,
      payload
    )
    values (
      coalesce(nullif(v_section ->> 'id', '')::uuid, gen_random_uuid()),
      p_tenant_id,
      nullif(v_section ->> 'page_id', '')::uuid,
      v_section ->> 'section_type',
      coalesce((v_section ->> 'sort_order')::int, v_index * 10),
      coalesce((v_section ->> 'visible')::boolean, true),
      coalesce(v_section -> 'payload', '{}'::jsonb)
    )
    on conflict (id) do update set
      page_id = excluded.page_id,
      section_type = excluded.section_type,
      sort_order = excluded.sort_order,
      visible = excluded.visible,
      payload = excluded.payload,
      updated_at = now();
    v_index := v_index + 1;
  end loop;

  return v_version;
end;
$$;

revoke all on function public.upsert_public_site_settings_atomic(
  uuid, text, text, boolean, boolean, text, boolean, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb, integer, jsonb, jsonb, text, text[]
) from public;

grant execute on function public.upsert_public_site_settings_atomic(
  uuid, text, text, boolean, boolean, text, boolean, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb, integer, jsonb, jsonb, text, text[]
) to service_role;
