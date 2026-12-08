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

/** How many requests no one has taken yet, for the panel's alert to follow. */
export async function countNewGuestRequestsAction(): Promise<number | null> {
  try {
    await requireStaff();
    const { countNewGuestRequests } = await import("@/services/guest-reception-requests");
    return await countNewGuestRequests();
  } catch {
    return null;
  }
}
