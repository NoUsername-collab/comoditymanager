import { cache } from "react";
import { computePaymentTotals } from "@/domain/payments/ledger";
import type { FinancialSnapshot } from "@/domain/payments/types";
import { getBookingById } from "@/services/bookings";
import { listBookingPayments } from "@/services/booking-payments";
import { listBookingCharges } from "@/services/booking-charges";
import {
  computeInvoiceFinancials,
  defaultStayInvoiceAmount,
  roomLeftToInvoice,
  sumIssuedInvoiceTotals,
} from "@/domain/invoice/invoice-allocation";
import { stayInvoiceState } from "@/domain/invoice/stay-charges";
import { listBookingInvoices } from "@/services/issued-invoice";

export const loadFinancialSnapshot = cache(
  async (bookingId: string): Promise<FinancialSnapshot | null> => {
    const [booking, payments, invoices, charges] = await Promise.all([
      getBookingById(bookingId),
      listBookingPayments(bookingId),
      listBookingInvoices(bookingId).catch(() => []),
      listBookingCharges(bookingId),
    ]);

    if (!booking) return null;

    const totalInvoiced = sumIssuedInvoiceTotals(invoices);
    // What the stay owes is the room plus what was charged to it (orders, minibar).
    const state = stayInvoiceState(booking.total_price, totalInvoiced, charges);
    const totals = computePaymentTotals(state.totalDue, payments);
    const invoiceFinancials = computeInvoiceFinancials(
      state.totalDue,
      totals.totalPaid,
      totalInvoiced,
    );

    return {
      ...totals,
      roomTotal: state.roomTotal,
      chargesTotal: Math.round((state.totalDue - state.roomTotal) * 100) / 100,
      totalInvoiced: invoiceFinancials.totalInvoiced,
      uninvoicedPaid: invoiceFinancials.uninvoicedPaid,
      remainingToInvoice: invoiceFinancials.remainingToInvoice,
      roomLeftToInvoice: roomLeftToInvoice(state),
      nextInvoiceAmount: defaultStayInvoiceAmount(state, invoiceFinancials),
      payments,
    };
  },
);
