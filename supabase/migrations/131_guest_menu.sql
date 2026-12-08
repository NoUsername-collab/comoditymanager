-- 131 — The property's menu: what it serves, by category, in each language.
--
-- Until now an owner could only write "Breakfast 8–10" as a line of text under
-- the guest app's services. A menu is now its own list: categories (breakfast,
-- dinner, drinks…), each with the hours it is served, and in each category the
-- dishes, with a description, a price, a photo from the photo library, the
-- allergens the law asks restaurants to name and a few marks (vegetarian…).
-- A dish can be marked as not available today without taking it off the menu.
--
-- Texts are kept per language like the site's ({"ro": …, "en": …}); a price is
-- in minor units (bani, cents) of the property's currency, and no price means
-- the dish is included (a breakfast in the room rate) or priced on request.
--
-- The whole menu is saved at once by save_guest_menu, so a half-saved menu is
-- never shown: categories and dishes not sent are removed, and the order sent
-- becomes the order shown.

create table if not exists public.menu_categories (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  name jsonb not null default '{}'::jsonb check (jsonb_typeof(name) = 'object'),
  -- A line under the category's name ("Included in the room rate").
  note jsonb not null default '{}'::jsonb check (jsonb_typeof(note) = 'object'),
  -- When it is served; both or neither.
  served_from time,
  served_until time,
  visible boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint menu_categories_tenant_id_id_key unique (tenant_id, id),
  constraint menu_categories_hours_check check ((served_from is null) = (served_until is null))
);

create table if not exists public.menu_items (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  category_id uuid not null,
  name jsonb not null default '{}'::jsonb check (jsonb_typeof(name) = 'object'),
  description jsonb not null default '{}'::jsonb check (jsonb_typeof(description) = 'object'),
  -- Minor units of the property's currency; null = included or on request.
  price_minor integer check (price_minor between 0 and 100000000),
  -- A photo from the property's library (the food album, usually).
  media_asset_id uuid references public.media_assets(id) on delete set null,
  -- The 14 allergens EU Regulation 1169/2011 asks food businesses to name.
  allergens text[] not null default '{}'::text[] check (
    allergens <@ array[
      'gluten', 'crustaceans', 'eggs', 'fish', 'peanuts', 'soy', 'milk',
      'nuts', 'celery', 'mustard', 'sesame', 'sulphites', 'lupin', 'molluscs'
    ]::text[]
  ),
  tags text[] not null default '{}'::text[] check (
    tags <@ array['vegetarian', 'vegan', 'gluten_free', 'spicy', 'local', 'house']::text[]
  ),
  -- Off for today ("sold out") without leaving the menu.
  available boolean not null default true,
  visible boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- A dish is in a category of its own property.
  constraint menu_items_category_fkey foreign key (tenant_id, category_id)
    references public.menu_categories (tenant_id, id) on delete cascade
);

create index if not exists menu_categories_tenant_idx
  on public.menu_categories (tenant_id, sort_order);
create index if not exists menu_items_category_idx
  on public.menu_items (tenant_id, category_id, sort_order);
create index if not exists menu_items_media_idx
  on public.menu_items (media_asset_id)
  where media_asset_id is not null;

drop trigger if exists menu_categories_updated_at on public.menu_categories;
create trigger menu_categories_updated_at
  before update on public.menu_categories
  for each row execute function public.set_updated_at();

drop trigger if exists menu_items_updated_at on public.menu_items;
create trigger menu_items_updated_at
  before update on public.menu_items
  for each row execute function public.set_updated_at();

alter table public.menu_categories enable row level security;
alter table public.menu_items enable row level security;

drop policy if exists tenant_isolation_menu_categories on public.menu_categories;
create policy tenant_isolation_menu_categories
  on public.menu_categories
  for all
  using (public.tenant_row_visible(tenant_id))
  with check (public.tenant_row_visible(tenant_id));

drop policy if exists tenant_isolation_menu_items on public.menu_items;
create policy tenant_isolation_menu_items
  on public.menu_items
  for all
  using (public.tenant_row_visible(tenant_id))
  with check (public.tenant_row_visible(tenant_id));

comment on table public.menu_categories is
  'Categoriile meniului (mic dejun, cină, băuturi), cu orele în care se servesc.';
comment on table public.menu_items is
  'Preparatele meniului: nume și descriere pe limbi, preț în subunități, poză din bibliotecă, alergeni.';

-- ── Saving the whole menu at once ──

create or replace function public.save_guest_menu(p_tenant_id uuid, p_categories jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  cat jsonb;
  item jsonb;
  cat_index integer := 0;
  item_index integer;
  kept_categories uuid[] := '{}';
  kept_items uuid[] := '{}';
begin
  if p_tenant_id is null or jsonb_typeof(p_categories) <> 'array' then
    raise exception 'menu.invalid';
  end if;

  -- An id that belongs to another property is never taken over.
  if exists (
    select 1
    from jsonb_array_elements(p_categories) c
    join public.menu_categories existing on existing.id = (c->>'id')::uuid
    where existing.tenant_id <> p_tenant_id
  ) or exists (
    select 1
    from jsonb_array_elements(p_categories) c
    cross join lateral jsonb_array_elements(coalesce(c->'items', '[]'::jsonb)) i
    join public.menu_items existing on existing.id = (i->>'id')::uuid
    where existing.tenant_id <> p_tenant_id
  ) then
    raise exception 'menu.foreign_id';
  end if;

  -- A photo must be one of this property's.
  if exists (
    select 1
    from jsonb_array_elements(p_categories) c
    cross join lateral jsonb_array_elements(coalesce(c->'items', '[]'::jsonb)) i
    where nullif(i->>'mediaAssetId', '') is not null
      and not exists (
        select 1 from public.media_assets m
        where m.id = (i->>'mediaAssetId')::uuid and m.tenant_id = p_tenant_id
      )
  ) then
    raise exception 'menu.foreign_photo';
  end if;

  for cat in select value from jsonb_array_elements(p_categories) loop
    insert into public.menu_categories as m (
      id, tenant_id, name, note, served_from, served_until, visible, sort_order
    ) values (
      (cat->>'id')::uuid,
      p_tenant_id,
      coalesce(cat->'name', '{}'::jsonb),
      coalesce(cat->'note', '{}'::jsonb),
      nullif(cat->>'servedFrom', '')::time,
      nullif(cat->>'servedUntil', '')::time,
      coalesce((cat->>'visible')::boolean, true),
      cat_index
    )
    on conflict (id) do update set
      name = excluded.name,
      note = excluded.note,
      served_from = excluded.served_from,
      served_until = excluded.served_until,
      visible = excluded.visible,
      sort_order = excluded.sort_order;
    kept_categories := kept_categories || (cat->>'id')::uuid;

    item_index := 0;
    for item in select value from jsonb_array_elements(coalesce(cat->'items', '[]'::jsonb)) loop
      insert into public.menu_items as m (
        id, tenant_id, category_id, name, description, price_minor, media_asset_id,
        allergens, tags, available, visible, sort_order
      ) values (
        (item->>'id')::uuid,
        p_tenant_id,
        (cat->>'id')::uuid,
        coalesce(item->'name', '{}'::jsonb),
        coalesce(item->'description', '{}'::jsonb),
        nullif(item->>'priceMinor', '')::integer,
        nullif(item->>'mediaAssetId', '')::uuid,
        coalesce(
          array(select jsonb_array_elements_text(coalesce(item->'allergens', '[]'::jsonb))),
          '{}'::text[]
        ),
        coalesce(
          array(select jsonb_array_elements_text(coalesce(item->'tags', '[]'::jsonb))),
          '{}'::text[]
        ),
        coalesce((item->>'available')::boolean, true),
        coalesce((item->>'visible')::boolean, true),
        item_index
      )
      on conflict (id) do update set
        category_id = excluded.category_id,
        name = excluded.name,
        description = excluded.description,
        price_minor = excluded.price_minor,
        media_asset_id = excluded.media_asset_id,
        allergens = excluded.allergens,
        tags = excluded.tags,
        available = excluded.available,
        visible = excluded.visible,
        sort_order = excluded.sort_order;
      kept_items := kept_items || (item->>'id')::uuid;
      item_index := item_index + 1;
    end loop;

    cat_index := cat_index + 1;
  end loop;

  -- What was not sent is gone from the menu.
  delete from public.menu_items
  where tenant_id = p_tenant_id and not (id = any(kept_items));
  delete from public.menu_categories
  where tenant_id = p_tenant_id and not (id = any(kept_categories));
end;
$$;

revoke all on function public.save_guest_menu(uuid, jsonb) from public;
revoke all on function public.save_guest_menu(uuid, jsonb) from anon, authenticated;
grant execute on function public.save_guest_menu(uuid, jsonb) to service_role;

comment on function public.save_guest_menu(uuid, jsonb) is
  'Salvează tot meniul unei proprietăți deodată: ordinea trimisă devine ordinea afișată, ce nu e trimis se șterge.';
