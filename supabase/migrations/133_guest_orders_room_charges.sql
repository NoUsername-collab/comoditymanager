-- 133 — Guests order from the menu, and what they order goes on the stay's bill.
--
-- A guest who is staying (checked in, not yet out) picks dishes in the guest
-- app and sends the order; reception or the kitchen takes it (preparing) and
-- marks it delivered, and only then is it charged to the room: one charge per
-- dish, on the stay's bill, paid with the room at check-out. An order cancelled
-- before it is delivered costs nothing.
--
-- Staff can also charge something by hand (the minibar, a bottle of wine) and
-- cancel a charge that was a mistake, as long as no invoice includes it.
--
-- Each charge keeps its own VAT rate: food and drinks are not always taxed like
-- the room (in Romania alcohol is at the standard rate, in Bulgaria restaurant
-- service is). A menu category says the rate of what it holds, a dish may say
-- its own; neither said means the country's rate for food.
--
-- The amount a stay owes is from now on the room price (bookings.total_price)
-- plus its charges that are not cancelled.

-- ── VAT on the menu ──

alter table public.menu_categories
  add column if not exists vat_rate numeric(5, 2)
    check (vat_rate is null or (vat_rate >= 0 and vat_rate <= 30));
alter table public.menu_items
  add column if not exists vat_rate numeric(5, 2)
    check (vat_rate is null or (vat_rate >= 0 and vat_rate <= 30));

comment on column public.menu_categories.vat_rate is
  'Cota TVA a preparatelor din categorie; null = cota țării pentru mâncare.';
comment on column public.menu_items.vat_rate is
  'Cota TVA a preparatului, dacă e alta decât a categoriei (ex. o băutură alcoolică).';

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
      id, tenant_id, name, note, served_from, served_until, visible, sort_order, vat_rate
    ) values (
      (cat->>'id')::uuid,
      p_tenant_id,
      coalesce(cat->'name', '{}'::jsonb),
      coalesce(cat->'note', '{}'::jsonb),
      nullif(cat->>'servedFrom', '')::time,
      nullif(cat->>'servedUntil', '')::time,
      coalesce((cat->>'visible')::boolean, true),
      cat_index,
      nullif(cat->>'vatRate', '')::numeric
    )
    on conflict (id) do update set
      name = excluded.name,
      note = excluded.note,
      served_from = excluded.served_from,
      served_until = excluded.served_until,
      visible = excluded.visible,
      sort_order = excluded.sort_order,
      vat_rate = excluded.vat_rate;
    kept_categories := kept_categories || (cat->>'id')::uuid;

    item_index := 0;
    for item in select value from jsonb_array_elements(coalesce(cat->'items', '[]'::jsonb)) loop
      insert into public.menu_items as m (
        id, tenant_id, category_id, name, description, price_minor, media_asset_id,
        allergens, tags, available, visible, sort_order, vat_rate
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
        item_index,
        nullif(item->>'vatRate', '')::numeric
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
        sort_order = excluded.sort_order,
        vat_rate = excluded.vat_rate;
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

-- ── Invoices: VAT per rate ──

-- An invoice with food at 11% and wine at 21% shows the VAT of each rate.
-- Invoices issued before keep their single vat_rate / vat_amount (this stays null).
alter table public.booking_invoices
  add column if not exists vat_breakdown jsonb
    check (vat_breakdown is null or jsonb_typeof(vat_breakdown) = 'array');

comment on column public.booking_invoices.vat_breakdown is
  'TVA pe cote: [{ rate, net, vat, gross }]; null pe facturile emise înainte, cu o singură cotă.';

-- ── Orders ──

create table if not exists public.guest_orders (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  booking_id uuid not null references public.bookings(id) on delete cascade,
  -- pending = sent, preparing = taken, delivered = brought and charged, cancelled.
  status text not null default 'pending'
    check (status in ('pending', 'preparing', 'delivered', 'cancelled')),
  -- What was ordered, as it was on the menu then:
  -- [{ menuItemId, name: {ro,en,bg}, quantity, unitPrice, vatRate }].
  items jsonb not null
    check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) between 1 and 30),
  total numeric(10, 2) not null check (total >= 0),
  note text not null default '' check (char_length(note) <= 400),
  handled_by uuid,
  handled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists guest_orders_open_idx
  on public.guest_orders (tenant_id, created_at)
  where status in ('pending', 'preparing');
create index if not exists guest_orders_booking_idx
  on public.guest_orders (tenant_id, booking_id, created_at desc);

drop trigger if exists guest_orders_updated_at on public.guest_orders;
create trigger guest_orders_updated_at
  before update on public.guest_orders
  for each row execute function public.set_updated_at();

alter table public.guest_orders enable row level security;
drop policy if exists guest_orders_tenant on public.guest_orders;
create policy guest_orders_tenant on public.guest_orders
  for all
  using (public.tenant_row_visible(tenant_id))
  with check (public.tenant_row_visible(tenant_id));

comment on table public.guest_orders is
  'Comenzile oaspeților din meniu, cu ce au cerut (cum era în meniu atunci) și starea: trimisă, se pregătește, livrată, anulată.';

-- ── Charges on the stay's bill ──

create table if not exists public.booking_charges (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  booking_id uuid not null references public.bookings(id) on delete cascade,
  source text not null check (source in ('guest_order', 'manual')),
  order_id uuid references public.guest_orders(id) on delete set null,
  menu_item_id uuid references public.menu_items(id) on delete set null,
  -- What it is, in each language it was written in: { ro, en, bg }.
  description jsonb not null check (jsonb_typeof(description) = 'object'),
  quantity integer not null check (quantity between 1 and 999),
  unit_price numeric(10, 2) not null check (unit_price >= 0),
  amount numeric(10, 2) not null
    check (amount >= 0 and amount = round(quantity * unit_price, 2)),
  vat_rate numeric(5, 2) not null check (vat_rate >= 0 and vat_rate <= 30),
  invoice_id uuid references public.booking_invoices(id) on delete set null,
  status text not null default 'active' check (status in ('active', 'void')),
  voided_at timestamptz,
  voided_by uuid,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint booking_charges_void_check check ((status = 'void') = (voided_at is not null)),
  -- An invoiced charge stays: a mistake on an invoice is corrected by a credit note.
  constraint booking_charges_invoiced_active_check check (invoice_id is null or status = 'active')
);

create index if not exists booking_charges_booking_idx
  on public.booking_charges (tenant_id, booking_id, created_at);
create index if not exists booking_charges_order_idx
  on public.booking_charges (order_id)
  where order_id is not null;

drop trigger if exists booking_charges_updated_at on public.booking_charges;
create trigger booking_charges_updated_at
  before update on public.booking_charges
  for each row execute function public.set_updated_at();

alter table public.booking_charges enable row level security;
drop policy if exists booking_charges_tenant on public.booking_charges;
create policy booking_charges_tenant on public.booking_charges
  for all
  using (public.tenant_row_visible(tenant_id))
  with check (public.tenant_row_visible(tenant_id));

comment on table public.booking_charges is
  'Ce se trece pe nota sejurului în afară de cazare: comenzi din meniu livrate și ce adaugă personalul de mână; fiecare cu cota ei de TVA.';

-- ── Delivering an order charges it, once ──

create or replace function public.deliver_guest_order(
  p_tenant_id uuid,
  p_order_id uuid,
  p_user_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  delivered public.guest_orders%rowtype;
begin
  update public.guest_orders
  set status = 'delivered', handled_by = p_user_id, handled_at = now()
  where id = p_order_id
    and tenant_id = p_tenant_id
    and status in ('pending', 'preparing')
  returning * into delivered;

  if not found then
    raise exception 'order.not_open';
  end if;

  insert into public.booking_charges (
    tenant_id, booking_id, source, order_id, menu_item_id, description,
    quantity, unit_price, amount, vat_rate, created_by
  )
  select
    delivered.tenant_id,
    delivered.booking_id,
    'guest_order',
    delivered.id,
    (
      select m.id from public.menu_items m
      where m.id = nullif(line->>'menuItemId', '')::uuid and m.tenant_id = p_tenant_id
    ),
    coalesce(line->'name', '{}'::jsonb),
    (line->>'quantity')::integer,
    (line->>'unitPrice')::numeric,
    round((line->>'quantity')::integer * (line->>'unitPrice')::numeric, 2),
    (line->>'vatRate')::numeric,
    p_user_id
  from jsonb_array_elements(delivered.items) line
  -- Something free (breakfast in the rate) is delivered but not charged.
  where (line->>'unitPrice')::numeric > 0;
end;
$$;

revoke all on function public.deliver_guest_order(uuid, uuid, uuid) from public;
revoke all on function public.deliver_guest_order(uuid, uuid, uuid) from anon, authenticated;
grant execute on function public.deliver_guest_order(uuid, uuid, uuid) to service_role;

comment on function public.deliver_guest_order(uuid, uuid, uuid) is
  'Marchează o comandă livrată și o trece pe nota sejurului, o singură dată.';
