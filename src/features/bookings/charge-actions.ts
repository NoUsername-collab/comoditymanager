"use server";

import { revalidatePath } from "next/cache";
import { getLocale, getTranslations } from "next-intl/server";
import { requireStaffPermission } from "@/lib/auth/require-staff";
import { ensureTenantContextFromRequest } from "@/lib/tenant/bind-request-context";
import { parseMenuPrice } from "@/domain/menu/types";
import { logAdminActivityFromSession } from "@/services/activity-log";
import { addManualCharge, voidBookingCharge } from "@/services/booking-charges";
import { refreshStayPaymentStatus } from "@/services/booking-payments";
import { getBookingById } from "@/services/bookings";
import { assertBookingPostCheckoutEditAllowed } from "@/services/bookings/post-checkout-guard";

export type ChargeActionResult = { ok: true } | { ok: false; error: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Charges something to the stay by hand (the minibar, a bottle of wine); reception staff. */
export async function addStayChargeAction(
  bookingId: string,
  input: { description: string; quantity: number; unitPrice: string; vatRate: number },
): Promise<ChargeActionResult> {
  await ensureTenantContextFromRequest();
  const t = await getTranslations("admin.pages.bookingDetail.bill");
  const tErr = await getTranslations("admin.serverActions");
  let staff;
  try {
    staff = await requireStaffPermission("reception_ops");
  } catch {
    return { ok: false, error: tErr("roleForbidden") };
  }
  if (!UUID.test(bookingId)) return { ok: false, error: tErr("genericError") };

  const booking = await getBookingById(bookingId);
  if (!booking || booking.status !== "confirmata") {
    return { ok: false, error: tErr("bookingNotFound") };
  }
  await assertBookingPostCheckoutEditAllowed(booking);

  const priceMinor = parseMenuPrice(input.unitPrice);
  if (priceMinor === "invalid" || priceMinor == null || priceMinor <= 0) {
    return { ok: false, error: t("errors.price") };
  }
  const locale = await getLocale();
  const result = await addManualCharge({
    bookingId,
    description: input.description,
    locale: locale === "en" || locale === "bg" ? locale : "ro",
    quantity: input.quantity,
    unitPrice: priceMinor / 100,
    vatRate: input.vatRate,
    userId: staff.user.id,
  });
  if (!result.ok) return { ok: false, error: t(`errors.${result.error}`) };

  await refreshStayPaymentStatus(bookingId);
  await logAdminActivityFromSession({
    action: "charge.added",
    entityType: "booking",
    entityId: bookingId,
    summary: `Pe notă: ${input.quantity} × ${input.description.trim()}`,
    metadata: { quantity: input.quantity, unit_price: priceMinor / 100, vat_rate: input.vatRate },
  });
  revalidatePath(`/admin/bookings/${bookingId}`);
  return { ok: true };
}

/** Cancels a charge no invoice includes yet; it stays listed, struck through. */
export async function voidStayChargeAction(chargeId: string): Promise<ChargeActionResult> {
  await ensureTenantContextFromRequest();
  const t = await getTranslations("admin.pages.bookingDetail.bill");
  const tErr = await getTranslations("admin.serverActions");
  let staff;
  try {
    staff = await requireStaffPermission("reception_ops");
  } catch {
    return { ok: false, error: tErr("roleForbidden") };
  }
  if (!UUID.test(chargeId)) return { ok: false, error: tErr("genericError") };

  const result = await voidBookingCharge(chargeId, staff.user.id);
  if (!result.ok) return { ok: false, error: t(`errors.${result.error}`) };
  const bookingId = result.bookingId!;

  await refreshStayPaymentStatus(bookingId);
  await logAdminActivityFromSession({
    action: "charge.voided",
    entityType: "booking",
    entityId: bookingId,
    summary: "Consumație anulată de pe notă",
    metadata: { charge_id: chargeId },
  });
  revalidatePath(`/admin/bookings/${bookingId}`);
  return { ok: true };
}
