-- 125 — Identity documents are kept at least as long as the law asks.
--
-- In Romania, HG 237/2001 has the property keep the copies of the tourists'
-- arrival and departure forms for 5 years, and the police may ask for them
-- in that time. The purge from 122 defaulted to 36 months, which would clear
-- the CNP and document numbers those forms are made of too early.
--
--   * the default becomes 60 months, and settings still on the old default
--     (36) move to it: no owner has chosen a period yet (122 just shipped);
--   * the purge never clears a Romanian property's documents before 60
--     months, whatever is stored, so the law holds in the database itself.

alter table public.pension_settings
  alter column guest_identity_retention_months set default 60;

update public.pension_settings
set guest_identity_retention_months = 60
where guest_identity_retention_months = 36;

create or replace function public.guest_retention_months_effective(p_months integer, p_country text)
returns integer
language sql
immutable
as $$
  select case when upper(coalesce(p_country, 'RO')) = 'RO' then greatest(p_months, 60) else p_months end;
$$;

comment on function public.guest_retention_months_effective(integer, text) is
  'The retention period the purge applies: at least 60 months for Romanian properties (HG 237/2001).';

create or replace function public.purge_expired_guest_identity(p_today date default current_date)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_guests integer := 0;
begin
  with periods as (
    select ps.tenant_id,
           public.guest_retention_months_effective(ps.guest_identity_retention_months, t.country) as months
    from public.pension_settings ps
    join public.tenants t on t.id = ps.tenant_id
  ),
  last_stay as (
    select b.tenant_id, b.guest_id, max(b.check_out) as last_out
    from public.bookings b
    where b.guest_id is not null and b.status <> 'anulata'
    group by b.tenant_id, b.guest_id
  ),
  open_stay as (
    select distinct b.tenant_id, b.guest_id
    from public.bookings b
    where b.guest_id is not null and b.status <> 'anulata' and b.check_out >= p_today
  ),
  expired as (
    select g.id, g.tenant_id
    from public.guests g
    join periods p on p.tenant_id = g.tenant_id
    left join last_stay ls on ls.tenant_id = g.tenant_id and ls.guest_id = g.id
    where g.erased_at is null
      and not exists (select 1 from open_stay os where os.tenant_id = g.tenant_id and os.guest_id = g.id)
      and coalesce(ls.last_out, g.created_at::date) < (p_today - make_interval(months => p.months))::date
      and (g.cnp is not null or g.doc_number is not null or g.doc_series is not null
           or g.national_id is not null or g.birth_date is not null or g.birth_place is not null
           or g.address is not null or g.doc_issue_date is not null)
  )
  update public.guests g set
    doc_series = null,
    doc_number = null,
    doc_issued_by = null,
    doc_issue_date = null,
    doc_expiry_date = null,
    cnp = null,
    birth_date = null,
    birth_place = null,
    address = null,
    national_id_type = null,
    national_id = null,
    identity_status = 'draft',
    identity_purged_at = now()
  from expired e
  where g.id = e.id and g.tenant_id = e.tenant_id;
  get diagnostics v_guests = row_count;

  update public.checkin_guests cg set
    document_type = null,
    document_series = null,
    document_number = null,
    national_id = null,
    birth_date = null
  from public.checkins c
  join public.bookings b on b.id = c.booking_id and b.tenant_id = c.tenant_id
  join public.pension_settings ps on ps.tenant_id = c.tenant_id
  join public.tenants t on t.id = c.tenant_id
  where cg.checkin_id = c.id
    and cg.tenant_id = c.tenant_id
    and b.check_out < (p_today - make_interval(
          months => public.guest_retention_months_effective(ps.guest_identity_retention_months, t.country)))::date
    and (cg.document_number is not null or cg.national_id is not null or cg.birth_date is not null
         or cg.document_series is not null);

  delete from public.guest_precheckin_submissions s
  using public.bookings b, public.pension_settings ps, public.tenants t
  where b.id = s.booking_id and b.tenant_id = s.tenant_id
    and ps.tenant_id = s.tenant_id
    and t.id = s.tenant_id
    and b.check_out < (p_today - make_interval(
          months => public.guest_retention_months_effective(ps.guest_identity_retention_months, t.country)))::date;

  return v_guests;
end;
$$;

revoke all on function public.purge_expired_guest_identity(date) from public, anon, authenticated;
