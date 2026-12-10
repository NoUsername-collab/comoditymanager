import { defaultFoodVatRate } from "@/domain/fiscal/country-fiscal-profile";
import {
  ORDER_MAX_OPEN,
  buildGuestOrder,
  canOrderNow,
  clockIn,
  orderFromRow,
  type BuildOrderError,
  type CartLine,
  type GuestOrder,
} from "@/domain/guest-app/order";
import { getMenuForTenant } from "@/services/menu";
import { getGuestAppPublicDb } from "./public-db";

/*
 * A guest's orders from the menu (migration 133), from the guest app: sent
 * only while the guest is in, priced from the menu as it is now, and called
 * back while nobody has started on them.
 */

const COLUMNS = "id, booking_id, status, items, total, note, created_at, handled_at";

export async function listGuestOrders(bookingId: string): Promise<GuestOrder[]> {
  const { tenantId, supabase } = await getGuestAppPublicDb();
  const { data, error } = await supabase
    .from("guest_orders")
    .select(COLUMNS)
    .eq("tenant_id", tenantId)
    .eq("booking_id", bookingId)
    .order("created_at", { ascending: false })
    .limit(20);
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => orderFromRow(row as Record<string, unknown>));
}

export type PlaceOrderResult =
  | { ok: true; order: GuestOrder }
  | { ok: false; error: "notIn" | "tooManyOpen" | "failed" }
  | { ok: false; error: "menu"; detail: BuildOrderError };

/** The stay is in the house: checked in by reception and not yet checked out. */
async function stayIsIn(tenantId: string, bookingId: string): Promise<boolean> {
  const { supabase } = await getGuestAppPublicDb();
  const [booking, checkin] = await Promise.all([
    supabase
      .from("bookings")
      .select("status, actual_check_out_at")
      .eq("tenant_id", tenantId)
      .eq("id", bookingId)
      .maybeSingle(),
    supabase
      .from("checkins")
      .select("checked_in_at")
      .eq("tenant_id", tenantId)
      .eq("booking_id", bookingId)
      .not("checked_in_at", "is", null)
      .limit(1)
      .maybeSingle(),
  ]);
  if (booking.error) throw new Error(booking.error.message);
  if (checkin.error) throw new Error(checkin.error.message);
  if (booking.data?.status !== "confirmata") return false;
  return canOrderNow({
    checkedInAt: (checkin.data?.checked_in_at as string | null | undefined) ?? null,
    checkedOutAt: (booking.data?.actual_check_out_at as string | null | undefined) ?? null,
  });
}

export async function placeGuestOrder(
  bookingId: string,
  cart: CartLine[],
  note: string,
): Promise<PlaceOrderResult> {
  const { tenantId, supabase } = await getGuestAppPublicDb();
  if (!(await stayIsIn(tenantId, bookingId))) return { ok: false, error: "notIn" };

  const [open, tenant, { menu }] = await Promise.all([
    supabase
      .from("guest_orders")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", tenantId)
      .eq("booking_id", bookingId)
      .in("status", ["pending", "preparing"]),
    supabase.from("tenants").select("country, timezone").eq("id", tenantId).maybeSingle(),
    getMenuForTenant(tenantId),
  ]);
  if (open.error) throw new Error(open.error.message);
  if ((open.count ?? 0) >= ORDER_MAX_OPEN) return { ok: false, error: "tooManyOpen" };

  const built = buildGuestOrder(menu, cart, {
    foodVatRate: defaultFoodVatRate(tenant.data?.country as string | null | undefined),
    now: clockIn((tenant.data?.timezone as string | null | undefined) || "Europe/Bucharest"),
  });
  if (!built.ok) return { ok: false, error: "menu", detail: built.error };

  const { data, error } = await supabase
    .from("guest_orders")
    .insert({
      tenant_id: tenantId,
      booking_id: bookingId,
      items: built.items,
      total: built.total,
      note: note.trim(),
    })
    .select(COLUMNS)
    .single();
  if (error) return { ok: false, error: "failed" };
  return { ok: true, order: orderFromRow(data as Record<string, unknown>) };
}

/** The guest calls an order back; only while it is still waiting to be taken. */
export async function cancelGuestOrderByGuest(
  bookingId: string,
  orderId: string,
): Promise<boolean> {
  const { tenantId, supabase } = await getGuestAppPublicDb();
  const { data, error } = await supabase
    .from("guest_orders")
    .update({ status: "cancelled" })
    .eq("tenant_id", tenantId)
    .eq("booking_id", bookingId)
    .eq("id", orderId)
    .eq("status", "pending")
    .select("id");
  if (error) throw new Error(error.message);
  return (data ?? []).length > 0;
}
