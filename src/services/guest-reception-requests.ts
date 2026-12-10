import { createAdminClient } from "@/lib/supabase/admin";
import { requireTenantIdForData } from "@/lib/tenant/guards";
import {
  guestRequestFromRow,
  sortStaffRequests,
  type GuestReceptionRequestSnapshot,
  type GuestReceptionRequestStatus,
  type StaffGuestRequest,
} from "@/domain/guest-app/reception-request";

/*
 * Guest requests as staff handle them (migrations 105, 132): every open one of
 * the property on the requests page, a stay's own on its file, and the count
 * of new ones in the panel's alert bar.
 */

const COLUMNS = "id, booking_id, kind, message, status, created_at, handled_at";

/** Handled requests stay on the page this long, so the last few are still in sight. */
const DONE_SHOWN_HOURS = 24;

export async function listGuestReceptionRequests(
  bookingId: string,
): Promise<GuestReceptionRequestSnapshot[]> {
  const tenantId = await requireTenantIdForData();
  const supabase = await createAdminClient();
  const { data, error } = await supabase
    .from("guest_reception_requests")
    .select(COLUMNS)
    .eq("tenant_id", tenantId)
    .eq("booking_id", bookingId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => guestRequestFromRow(row as Record<string, unknown>));
}

type BookedRoom = { name?: string | null };

/** Open requests of the property, and those handled in the last day, each with its stay. */
export async function listStaffGuestRequests(now = new Date()): Promise<StaffGuestRequest[]> {
  const tenantId = await requireTenantIdForData();
  const supabase = await createAdminClient();
  const doneSince = new Date(now.getTime() - DONE_SHOWN_HOURS * 3_600_000).toISOString();
  const { data, error } = await supabase
    .from("guest_reception_requests")
    .select(
      `${COLUMNS},
      bookings ( guest_name, check_in, check_out, booking_rooms ( rooms ( name ) ) )`,
    )
    .eq("tenant_id", tenantId)
    .or(`status.neq.done,handled_at.gte.${doneSince}`)
    .order("created_at", { ascending: true })
    .limit(300);
  if (error) throw new Error(error.message);

  return sortStaffRequests(
    (data ?? []).map((row) => {
      const raw = row as Record<string, unknown>;
      const bookingRaw = raw.bookings as Record<string, unknown> | Record<string, unknown>[] | null;
      const booking = (Array.isArray(bookingRaw) ? bookingRaw[0] : bookingRaw) ?? {};
      const rooms = (booking.booking_rooms as { rooms: BookedRoom | BookedRoom[] | null }[]) ?? [];
      return {
        ...guestRequestFromRow(raw),
        bookingId: String(raw.booking_id),
        guestName: typeof booking.guest_name === "string" ? booking.guest_name : "",
        checkIn: String(booking.check_in ?? ""),
        checkOut: String(booking.check_out ?? ""),
        roomLabels: rooms
          .map((r) => (Array.isArray(r.rooms) ? r.rooms[0] : r.rooms)?.name ?? "")
          .filter(Boolean),
      };
    }),
  );
}

/** How many requests no one has taken yet. */
export async function countNewGuestRequests(): Promise<number> {
  const tenantId = await requireTenantIdForData();
  const supabase = await createAdminClient();
  const { count, error } = await supabase
    .from("guest_reception_requests")
    .select("id", { count: "exact", head: true })
    .eq("tenant_id", tenantId)
    .eq("status", "pending");
  if (error) throw new Error(error.message);
  return count ?? 0;
}

/**
 * Moves a request on (taken, done) or back (reopened), noting who and when.
 * Returns its stay, for the pages to refresh; null when it is not this property's.
 */
export async function setGuestRequestStatus(
  requestId: string,
  status: GuestReceptionRequestStatus,
  staffUserId: string,
): Promise<{ bookingId: string } | null> {
  const tenantId = await requireTenantIdForData();
  const supabase = await createAdminClient();
  const { data, error } = await supabase
    .from("guest_reception_requests")
    .update({
      status,
      handled_at: status === "pending" ? null : new Date().toISOString(),
      handled_by: status === "pending" ? null : staffUserId,
    })
    .eq("tenant_id", tenantId)
    .eq("id", requestId)
    .select("booking_id")
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? { bookingId: String(data.booking_id) } : null;
}
