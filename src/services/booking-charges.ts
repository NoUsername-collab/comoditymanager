import { cache } from "react";
import { createPublicAdminClient } from "@/lib/supabase/admin";
import { requireTenantIdForData } from "@/lib/tenant/guards";
import { roundMoney } from "@/domain/payments/ledger";
import {
  CHARGE_DESCRIPTION_MAX,
  CHARGE_QUANTITY_MAX,
  CHARGE_UNIT_PRICE_MAX,
  canVoidCharge,
  chargeFromRow,
  stayAmountDue,
  type BookingCharge,
} from "@/domain/payments/charges";
import type { MenuText } from "@/domain/menu/types";

/*
 * Charges on a stay's bill besides the room (migration 133): delivered menu
 * orders (deliver_guest_order) and what staff charge by hand.
 */

const COLUMNS =
  "id, booking_id, source, order_id, description, quantity, unit_price, amount, vat_rate, invoice_id, status, created_at, voided_at";

async function readCharges(tenantId: string, bookingId: string): Promise<BookingCharge[]> {
  const { data, error } = await createPublicAdminClient()
    .from("booking_charges")
    .select(COLUMNS)
    .eq("tenant_id", tenantId)
    .eq("booking_id", bookingId)
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => chargeFromRow(row as Record<string, unknown>));
}

/** Every charge of a stay, cancelled ones included, oldest first. */
export const listBookingCharges = cache(async (bookingId: string): Promise<BookingCharge[]> => {
  const tenantId = await requireTenantIdForData();
  return readCharges(tenantId, bookingId);
});

/** A stay's charges for the guest app, which knows its property without a staff session. */
export async function listBookingChargesForTenant(
  tenantId: string,
  bookingId: string,
): Promise<BookingCharge[]> {
  return readCharges(tenantId, bookingId);
}

/**
 * What a stay owes, read fresh: its room price plus the charges not
 * cancelled. Fresh because it is asked right after a charge changes.
 */
export async function stayAmountDueForBooking(bookingId: string): Promise<number> {
  const tenantId = await requireTenantIdForData();
  const [booking, charges] = await Promise.all([
    createPublicAdminClient()
      .from("bookings")
      .select("total_price")
      .eq("tenant_id", tenantId)
      .eq("id", bookingId)
      .maybeSingle(),
    readCharges(tenantId, bookingId),
  ]);
  if (booking.error) throw new Error(booking.error.message);
  return stayAmountDue(booking.data?.total_price as number | null | undefined, charges);
}

export type ManualChargeInput = {
  bookingId: string;
  description: string;
  locale: "ro" | "en" | "bg";
  quantity: number;
  unitPrice: number;
  vatRate: number;
  userId: string | null;
};

export type ChargeResult = { ok: true } | { ok: false; error: "invalid" | "notFound" | "invoiced" };

export async function addManualCharge(input: ManualChargeInput): Promise<ChargeResult> {
  const description = input.description.trim();
  const unitPrice = roundMoney(input.unitPrice);
  if (
    description.length < 2 ||
    description.length > CHARGE_DESCRIPTION_MAX ||
    !Number.isInteger(input.quantity) ||
    input.quantity < 1 ||
    input.quantity > CHARGE_QUANTITY_MAX ||
    !Number.isFinite(unitPrice) ||
    unitPrice <= 0 ||
    unitPrice > CHARGE_UNIT_PRICE_MAX ||
    !(input.vatRate >= 0 && input.vatRate <= 30)
  ) {
    return { ok: false, error: "invalid" };
  }
  const tenantId = await requireTenantIdForData();
  const supabase = createPublicAdminClient();
  const { data: booking } = await supabase
    .from("bookings")
    .select("id")
    .eq("tenant_id", tenantId)
    .eq("id", input.bookingId)
    .maybeSingle();
  if (!booking) return { ok: false, error: "notFound" };

  const text: MenuText = { [input.locale]: description };
  const { error } = await supabase.from("booking_charges").insert({
    tenant_id: tenantId,
    booking_id: input.bookingId,
    source: "manual",
    description: text,
    quantity: input.quantity,
    unit_price: unitPrice,
    amount: roundMoney(input.quantity * unitPrice),
    vat_rate: input.vatRate,
    created_by: input.userId,
  });
  if (error) throw new Error(error.message);
  return { ok: true };
}

/** Cancels a charge no invoice includes yet; it stays listed, struck through. */
export async function voidBookingCharge(
  chargeId: string,
  userId: string | null,
): Promise<ChargeResult & { bookingId?: string }> {
  const tenantId = await requireTenantIdForData();
  const supabase = createPublicAdminClient();
  const { data } = await supabase
    .from("booking_charges")
    .select(COLUMNS)
    .eq("tenant_id", tenantId)
    .eq("id", chargeId)
    .maybeSingle();
  if (!data) return { ok: false, error: "notFound" };
  const charge = chargeFromRow(data as Record<string, unknown>);
  if (!canVoidCharge(charge)) return { ok: false, error: "invoiced" };

  const { data: updated, error } = await supabase
    .from("booking_charges")
    .update({ status: "void", voided_at: new Date().toISOString(), voided_by: userId })
    .eq("tenant_id", tenantId)
    .eq("id", chargeId)
    .eq("status", "active")
    .is("invoice_id", null)
    .select("id");
  if (error) throw new Error(error.message);
  if (!updated?.length) return { ok: false, error: "invoiced" };
  return { ok: true, bookingId: charge.bookingId };
}

/** Records that an invoice bills these charges, so the next one does not bill them again. */
export async function markChargesInvoiced(chargeIds: string[], invoiceId: string): Promise<void> {
  if (chargeIds.length === 0) return;
  const tenantId = await requireTenantIdForData();
  const { error } = await createPublicAdminClient()
    .from("booking_charges")
    .update({ invoice_id: invoiceId })
    .eq("tenant_id", tenantId)
    .in("id", chargeIds)
    .eq("status", "active")
    .is("invoice_id", null);
  if (error) throw new Error(error.message);
}
