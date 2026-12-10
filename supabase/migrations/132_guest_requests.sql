-- 132 — Guest requests: what is asked, and how far reception got with it.
--
-- Until now a guest could only write a free message (migration 105), which
-- reception saw only by opening the stay's file, and could mark as seen. A
-- request now has a kind: a free message, or one of the things guests ask for
-- most (towels, toiletries, bedding, cleaning, something broken, a later
-- check-out, a taxi), where the guest's own words are optional. Reception takes
-- it (seen) and marks it done; the guest sees each step. Every open request of
-- the property is listed on one page of the panel.
--
-- Staff are told of a new request by email unless the property turns it off
-- (pension_settings.email_notify_guest_request).

alter table public.guest_reception_requests
  add column if not exists kind text not null default 'message',
  add column if not exists handled_at timestamptz,
  add column if not exists handled_by uuid,
  add column if not exists updated_at timestamptz not null default now();

alter table public.guest_reception_requests
  drop constraint if exists guest_reception_requests_kind_check;
alter table public.guest_reception_requests
  add constraint guest_reception_requests_kind_check check (
    kind in (
      'message', 'towels', 'toiletries', 'bedding', 'cleaning',
      'maintenance', 'late_checkout', 'taxi'
    )
  );

-- A quick request may come without words; a free message needs some.
alter table public.guest_reception_requests
  drop constraint if exists guest_reception_requests_message_check;
alter table public.guest_reception_requests
  add constraint guest_reception_requests_message_check check (
    char_length(message) <= 400
    and (kind <> 'message' or char_length(message) >= 2)
  );

-- pending = sent, seen = taken by reception, done = handled.
alter table public.guest_reception_requests
  drop constraint if exists guest_reception_requests_status_check;
alter table public.guest_reception_requests
  add constraint guest_reception_requests_status_check check (
    status in ('pending', 'seen', 'done')
  );

create index if not exists guest_reception_requests_open_idx
  on public.guest_reception_requests (tenant_id, created_at)
  where status <> 'done';

drop trigger if exists guest_reception_requests_updated_at on public.guest_reception_requests;
create trigger guest_reception_requests_updated_at
  before update on public.guest_reception_requests
  for each row execute function public.set_updated_at();

comment on table public.guest_reception_requests is
  'Cererile oaspeților din aplicație (mesaj liber sau cerere rapidă: prosoape, curățenie…), cu starea lor: trimisă, preluată, rezolvată.';
comment on column public.guest_reception_requests.handled_by is
  'Cine din personal a preluat sau rezolvat cererea ultima dată.';

alter table public.pension_settings
  add column if not exists email_notify_guest_request boolean not null default true;

comment on column public.pension_settings.email_notify_guest_request is
  'Personalul primește email la fiecare cerere nouă din aplicația oaspeților.';
