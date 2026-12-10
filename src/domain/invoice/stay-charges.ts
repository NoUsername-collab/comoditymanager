import {
  activeChargesTotal,
  chargeLabel,
  stayAmountDue,
  uninvoicedCharges,
  type BookingCharge,
} from "@/domain/payments/charges";
import { roundMoney } from "@/domain/payments/ledger";
import type { InvoiceChargeInput } from "./issued-invoice";
import type { StayInvoiceState } from "./invoice-allocation";

/** Where a stay's invoicing stands, its charges included. */
export function stayInvoiceState(
  roomTotal: number | null | undefined,
  invoicedTotal: number,
  charges: BookingCharge[],
): StayInvoiceState & { totalDue: number } {
  const room = roundMoney(Math.max(0, Number(roomTotal ?? 0)));
  return {
    roomTotal: room,
    invoicedTotal,
    invoicedChargesTotal: activeChargesTotal(
      charges.filter((c) => c.status === "active" && c.invoiceId != null),
    ),
    openChargesTotal: activeChargesTotal(uninvoicedCharges(charges)),
    totalDue: stayAmountDue(room, charges),
  };
}

/** The charges an invoice bills, as its lines, in the invoice's language. */
export function chargesForInvoice(charges: BookingCharge[], locale: string): InvoiceChargeInput[] {
  return uninvoicedCharges(charges).map((charge) => ({
    charge_id: charge.id,
    description: chargeLabel(charge, locale),
    quantity: charge.quantity,
    unit_price: charge.unitPrice,
    amount: charge.amount,
    vat_rate: charge.vatRate,
  }));
}
