-- 130 — The activity log keeps one year.
--
-- Every booking change, check-in and setting writes a row to
-- admin_activity_log (about ten rows per booking, close to half of what a
-- property keeps in the database), and nothing ever removed them. The log is
-- for seeing and undoing recent work; bookings, invoices and payments keep
-- their own records. Rows older than a year now go, a batch per daily run.
--
-- A newer row that undid an older one keeps its own entry: reverts_log_id is
-- set to null on delete (migration 033).

create or replace function public.purge_old_activity_log(
  p_keep interval default interval '1 year',
  p_batch integer default 50000
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  removed integer;
begin
  delete from public.admin_activity_log
  where id in (
    select id
    from public.admin_activity_log
    where created_at < now() - p_keep
    order by created_at
    limit p_batch
  );
  get diagnostics removed = row_count;
  return removed;
end;
$$;

revoke all on function public.purge_old_activity_log(interval, integer) from public;
revoke all on function public.purge_old_activity_log(interval, integer) from anon, authenticated;
grant execute on function public.purge_old_activity_log(interval, integer) to service_role;

comment on function public.purge_old_activity_log(interval, integer) is
  'Șterge rândurile din jurnalul de activitate mai vechi de un an (un lot pe rulare zilnică).';
