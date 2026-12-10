import { createAdminClient } from "@/lib/supabase/admin";
import { requireTenantIdForData } from "@/lib/tenant/guards";
import {
  orderFromRow,
  type GuestOrder,
  type StaffGuestOrder,
} from "@/domain/guest-app/order";
import { refreshStayPaymentStatus } from "@/services/booking-payments";

/*
 * Guest orders as staff handle them (migration 133): the open ones of the
 * property beside the guest requests, a stay's own on its file, and the
 * count of new ones in the panel's alert bar. Delivering one charges it to
 * the stay (deliver_guest_order), once.
 */

const COLUMNS = "id, booking_id, status, items, total, note, created_at, handled_at";

/** Delivered and cancelled orders stay in sight this long. */
const CLOSED_SHOWN_HOURS = 24;

type BookedRoom = { name?: string | null };

export async function listBookingGuestOrders(bookingId: string): Promise<GuestOrder[]> {
  const tenantId = await requireTenantIdForData();
  const supabase = await createAdminClient();
  const { data, error } = await supabase
    .from("guest_orders")
    .select(COLUMNS)
    .eq("tenant_id", tenantId)
    .eq("booking_id", bookingId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => orderFromRow(row as Record<string, unknown>));
}

/** Open orders first (oldest first: they have waited longest), then those closed in the last day. */
export async function listStaffGuestOrders(now = new Date()): Promise<StaffGuestOrder[]> {
  const tenantId = await requireTenantIdForData();
  const supabase = await createAdminClient();
  const closedSince = new Date(now.getTime() - CLOSED_SHOWN_HOURS * 3_600_000).toISOString();
  const { data, error } = await supabase
    .from("guest_orders")
    .select(`${COLUMNS}, bookings ( guest_name, booking_rooms ( rooms ( name ) ) )`)
    .eq("tenant_id", tenantId)
    .or(`status.in.(pending,preparing),updated_at.gte.${closedSince}`)
    .order("created_at", { ascending: true })
    .limit(200);
  if (error) throw new Error(error.message);

  const orders = (data ?? []).map((row) => {
    const raw = row as Record<string, unknown>;
    const bookingRaw = raw.bookings as Record<string, unknown> | Record<string, unknown>[] | null;
    const booking = (Array.isArray(bookingRaw) ? bookingRaw[0] : bookingRaw) ?? {};
    const rooms = (booking.booking_rooms as { rooms: BookedRoom | BookedRoom[] | null }[]) ?? [];
    return {
      ...orderFromRow(raw),
      guestName: typeof booking.guest_name === "string" ? booking.guest_name : "",
      roomLabels: rooms
        .map((r) => (Array.isArray(r.rooms) ? r.rooms[0] : r.rooms)?.name ?? "")
        .filter(Boolean),
    };
  });
  const rank = { pending: 0, preparing: 1, delivered: 2, cancelled: 2 } as const;
  return orders.sort(
    (a, b) =>
      rank[a.status] - rank[b.status] ||
      (rank[a.status] < 2
        ? a.createdAt.localeCompare(b.createdAt)
        : (b.handledAt ?? b.createdAt).localeCompare(a.handledAt ?? a.createdAt)),
  );
}

/** How many orders no one has taken yet. */
export async function countNewGuestOrders(): Promise<number> {
  const tenantId = await requireTenantIdForData();
  const supabase = await createAdminClient();
  const { count, error } = await supabase
    .from("guest_orders")
    .select("id", { count: "exact", head: true })
    .eq("tenant_id", tenantId)
    .eq("status", "pending");
  if (error) throw new Error(error.message);
  return count ?? 0;
}

/**
 * Takes an order (preparing) or cancels it, while it is open. Returns its
 * stay; null when it is not this property's or no longer open.
 */
export async function setGuestOrderStatus(
  orderId: string,
  status: "preparing" | "cancelled",
  staffUserId: string,
): Promise<{ bookingId: string } | null> {
  const tenantId = await requireTenantIdForData();
  const supabase = await createAdminClient();
  const { data, error } = await supabase
    .from("guest_orders")
    .update({ status, handled_at: new Date().toISOString(), handled_by: staffUserId })
    .eq("tenant_id", tenantId)
    .eq("id", orderId)
    .in("status", status === "preparing" ? ["pending"] : ["pending", "preparing"])
    .select("booking_id")
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? { bookingId: String(data.booking_id) } : null;
}

/** Marks an order delivered and charges it to the stay, once; the stay's paid status follows. */
export async function deliverGuestOrder(
  orderId: string,
  staffUserId: string,
): Promise<{ bookingId: string } | null> {
  const tenantId = await requireTenantIdForData();
  const supabase = await createAdminClient();
  const { data: order } = await supabase
    .from("guest_orders")
    .select("booking_id")
    .eq("tenant_id", tenantId)
    .eq("id", orderId)
    .maybeSingle();
  if (!order) return null;

  const { error } = await supabase.rpc("deliver_guest_order", {
    p_tenant_id: tenantId,
    p_order_id: orderId,
    p_user_id: staffUserId,
  });
  if (error) {
    if (error.message.includes("order.not_open")) return null;
    throw new Error(error.message);
  }
  const bookingId = String(order.booking_id);
  await refreshStayPaymentStatus(bookingId);
  return { bookingId };
}
