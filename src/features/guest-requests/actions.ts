"use server";

import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { requireStaff, requireStaffPermission } from "@/lib/auth/require-staff";
import type { GuestReceptionRequestStatus } from "@/domain/guest-app/reception-request";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STATUSES: GuestReceptionRequestStatus[] = ["pending", "seen", "done"];

export type GuestRequestActionResult = { ok: true } | { ok: false; error: string };

/** Takes a guest's request, marks it done, or reopens it; reception staff only. */
export async function setGuestRequestStatusAction(
  requestId: string,
  status: GuestReceptionRequestStatus,
): Promise<GuestRequestActionResult> {
  const t = await getTranslations("admin.serverActions");
  if (!UUID.test(requestId) || !STATUSES.includes(status)) {
    return { ok: false, error: t("genericError") };
  }
  let staff;
  try {
    staff = await requireStaffPermission("reception_ops");
  } catch {
    return { ok: false, error: t("roleForbidden") };
  }
  const { setGuestRequestStatus } = await import("@/services/guest-reception-requests");
  const updated = await setGuestRequestStatus(requestId, status, staff.user.id).catch(() => null);
  if (!updated) return { ok: false, error: t("genericError") };

  revalidatePath("/admin/cereri");
  revalidatePath(`/admin/bookings/${updated.bookingId}`);
  return { ok: true };
}


/** Takes a guest's order (preparing) or cancels it while it is open; reception staff only. */
export async function setGuestOrderStatusAction(
  orderId: string,
  status: "preparing" | "cancelled",
): Promise<GuestRequestActionResult> {
  const t = await getTranslations("admin.serverActions");
  if (!UUID.test(orderId) || (status !== "preparing" && status !== "cancelled")) {
    return { ok: false, error: t("genericError") };
  }
  let staff;
  try {
    staff = await requireStaffPermission("reception_ops");
  } catch {
    return { ok: false, error: t("roleForbidden") };
  }
  const { setGuestOrderStatus } = await import("@/services/guest-orders");
  const updated = await setGuestOrderStatus(orderId, status, staff.user.id).catch(() => null);
  if (!updated) return { ok: false, error: t("orderNoLongerOpen") };

  revalidatePath("/admin/cereri");
  revalidatePath(`/admin/bookings/${updated.bookingId}`);
  return { ok: true };
}

/** Marks a guest's order delivered, which charges it to the stay; reception staff only. */
export async function deliverGuestOrderAction(orderId: string): Promise<GuestRequestActionResult> {
  const t = await getTranslations("admin.serverActions");
  if (!UUID.test(orderId)) return { ok: false, error: t("genericError") };
  let staff;
  try {
    staff = await requireStaffPermission("reception_ops");
  } catch {
    return { ok: false, error: t("roleForbidden") };
  }
  const { deliverGuestOrder } = await import("@/services/guest-orders");
  const delivered = await deliverGuestOrder(orderId, staff.user.id).catch(() => undefined);
  if (delivered === undefined) return { ok: false, error: t("genericError") };
  if (delivered === null) return { ok: false, error: t("orderNoLongerOpen") };

  revalidatePath("/admin/cereri");
  revalidatePath(`/admin/bookings/${delivered.bookingId}`);
  return { ok: true };
}

/** New guest requests and orders no one has taken yet, for the panel's alert to follow. */
export async function countNewGuestWorkAction(): Promise<{
  requests: number;
  orders: number;
} | null> {
  try {
    await requireStaff();
    const [{ countNewGuestRequests }, { countNewGuestOrders }] = await Promise.all([
      import("@/services/guest-reception-requests"),
      import("@/services/guest-orders"),
    ]);
    const [requests, orders] = await Promise.all([countNewGuestRequests(), countNewGuestOrders()]);
    return { requests, orders };
  } catch {
    return null;
  }
}
