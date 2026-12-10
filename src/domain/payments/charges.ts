import { pickMenuText, type MenuLocale, type MenuText } from "@/domain/menu/types";
import { roundMoney } from "./ledger";
import type { GuestOrder } from "@/domain/guest-app/order";

/*
 * What a stay owes besides the room (migration 133): menu orders once
 * delivered, and what staff charge by hand. Each charge keeps its VAT rate;
 * a cancelled one stays listed but owes nothing.
 */

export type BookingChargeSource = "guest_order" | "manual";

export type BookingCharge = {
  id: string;
  bookingId: string;
  source: BookingChargeSource;
  orderId: string | null;
  description: MenuText;
  quantity: number;
  unitPrice: number;
  amount: number;
  vatRate: number;
  invoiceId: string | null;
  status: "active" | "void";
  createdAt: string;
  voidedAt: string | null;
};

/** A stay's bill as staff see it on its page. */
export type StayBillData = {
  charges: BookingCharge[];
  /** Orders still waiting or being prepared; delivered ones are already charges. */
  openOrders: GuestOrder[];
  currency: string;
  vat: { enabled: boolean; choices: number[]; defaultRate: number };
};

export const CHARGE_DESCRIPTION_MAX = 120;
export const CHARGE_QUANTITY_MAX = 999;
export const CHARGE_UNIT_PRICE_MAX = 100_000;

function text(raw: unknown): MenuText {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: MenuText = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (
      (key === "ro" || key === "en" || key === "bg") &&
      typeof value === "string" &&
      value.trim()
    ) {
      out[key] = value.trim();
    }
  }
  return out;
}

export function chargeFromRow(row: Record<string, unknown>): BookingCharge {
  return {
    id: String(row.id),
    bookingId: String(row.booking_id),
    source: row.source === "guest_order" ? "guest_order" : "manual",
    orderId: typeof row.order_id === "string" ? row.order_id : null,
    description: text(row.description),
    quantity: Number(row.quantity ?? 1),
    unitPrice: Number(row.unit_price ?? 0),
    amount: Number(row.amount ?? 0),
    vatRate: Number(row.vat_rate ?? 0),
    invoiceId: typeof row.invoice_id === "string" ? row.invoice_id : null,
    status: row.status === "void" ? "void" : "active",
    createdAt: String(row.created_at ?? ""),
    voidedAt: typeof row.voided_at === "string" ? row.voided_at : null,
  };
}

/** What the charges that are not cancelled add to the bill. */
export function activeChargesTotal(charges: Pick<BookingCharge, "status" | "amount">[]): number {
  return roundMoney(
    charges.filter((c) => c.status === "active").reduce((sum, c) => sum + c.amount, 0),
  );
}

/** What a stay owes: the room, plus what was charged to it. */
export function stayAmountDue(
  roomTotal: number | null | undefined,
  charges: Pick<BookingCharge, "status" | "amount">[],
): number {
  return roundMoney(Math.max(0, Number(roomTotal ?? 0)) + activeChargesTotal(charges));
}

/** Charges no invoice includes yet, which the next final invoice lists one by one. */
export function uninvoicedCharges<T extends Pick<BookingCharge, "status" | "invoiceId">>(
  charges: T[],
): T[] {
  return charges.filter((c) => c.status === "active" && c.invoiceId == null);
}

/** A charge can be cancelled while no invoice includes it. */
export function canVoidCharge(charge: Pick<BookingCharge, "status" | "invoiceId">): boolean {
  return charge.status === "active" && charge.invoiceId == null;
}

export function chargeLabel(
  charge: Pick<BookingCharge, "description">,
  locale: string,
  primary: MenuLocale = "ro",
): string {
  return pickMenuText(charge.description, locale, primary);
}
