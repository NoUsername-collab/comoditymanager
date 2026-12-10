import { describe, expect, it } from "vitest";
import type { BookingCharge } from "@/domain/payments/charges";
import { canVoidCharge, stayAmountDue } from "@/domain/payments/charges";
import {
  defaultStayInvoiceAmount,
  roomLeftToInvoice,
  splitInvoiceAmount,
} from "../invoice-allocation";
import { buildAllocatedInvoiceDocument, summarizeInvoiceVat } from "../issued-invoice";
import { chargesForInvoice, stayInvoiceState } from "../stay-charges";

function charge(id: string, change: Partial<BookingCharge> = {}): BookingCharge {
  return {
    id,
    bookingId: "b1",
    source: "guest_order",
    orderId: "o1",
    description: { ro: `Consumație ${id}`, en: `Charge ${id}` },
    quantity: 1,
    unitPrice: 50,
    amount: 50,
    vatRate: 11,
    invoiceId: null,
    status: "active",
    createdAt: "2026-12-10T12:00:00Z",
    voidedAt: null,
    ...change,
  };
}

describe("a stay's bill", () => {
  it("owes the room and its active charges, not the cancelled ones", () => {
    const charges = [
      charge("a", { amount: 37 }),
      charge("b", { amount: 90, vatRate: 21 }),
      charge("c", { amount: 20, status: "void", voidedAt: "2026-12-10T13:00:00Z" }),
    ];
    expect(stayAmountDue(400, charges)).toBe(527);
  });

  it("cancels a charge only while no invoice includes it", () => {
    expect(canVoidCharge({ status: "active", invoiceId: null })).toBe(true);
    expect(canVoidCharge({ status: "active", invoiceId: "inv1" })).toBe(false);
    expect(canVoidCharge({ status: "void", invoiceId: null })).toBe(false);
  });

  it("tells invoiced charges from open ones", () => {
    const state = stayInvoiceState(400, 460, [
      charge("a", { amount: 60, invoiceId: "inv1" }),
      charge("b", { amount: 30 }),
    ]);
    expect(state).toMatchObject({
      roomTotal: 400,
      invoicedChargesTotal: 60,
      openChargesTotal: 30,
      totalDue: 490,
    });
    expect(roomLeftToInvoice(state)).toBe(0);
  });

  it("lists open charges as invoice lines in the invoice's language", () => {
    const lines = chargesForInvoice(
      [
        charge("a", { quantity: 2, unitPrice: 18.5, amount: 37 }),
        charge("b", { invoiceId: "inv1" }),
        charge("c", { status: "void", voidedAt: "2026-12-10T13:00:00Z" }),
      ],
      "en",
    );
    expect(lines).toEqual([
      {
        charge_id: "a",
        description: "Charge a",
        quantity: 2,
        unit_price: 18.5,
        amount: 37,
        vat_rate: 11,
      },
    ]);
  });
});

describe("invoicing charges on the final invoice only", () => {
  const state = {
    roomTotal: 400,
    invoicedTotal: 0,
    invoicedChargesTotal: 0,
    openChargesTotal: 127,
  };

  it("bills everything left, the charges included", () => {
    expect(splitInvoiceAmount(state, 527)).toEqual({
      ok: true,
      accommodation: 400,
      includeCharges: true,
    });
  });

  it("bills an advance as room only", () => {
    expect(splitInvoiceAmount(state, 150)).toEqual({
      ok: true,
      accommodation: 150,
      includeCharges: false,
    });
    expect(splitInvoiceAmount(state, 400)).toMatchObject({ ok: true, includeCharges: false });
  });

  it("refuses an amount that would invoice part of the charges", () => {
    expect(splitInvoiceAmount(state, 450)).toEqual({
      ok: false,
      error: "invoice.charges_on_final",
      roomLeft: 400,
    });
  });

  it("bills just the charges once the room is invoiced", () => {
    const roomDone = { ...state, invoicedTotal: 400 };
    expect(splitInvoiceAmount(roomDone, 127)).toEqual({
      ok: true,
      accommodation: 0,
      includeCharges: true,
    });
  });

  it("offers what was paid, or the room when that would split the charges", () => {
    expect(defaultStayInvoiceAmount(state, { remainingToInvoice: 527, uninvoicedPaid: 200 })).toBe(
      200,
    );
    expect(defaultStayInvoiceAmount(state, { remainingToInvoice: 527, uninvoicedPaid: 450 })).toBe(
      400,
    );
  });
});

describe("VAT per rate", () => {
  it("works VAT out once per rate, on prices that include it", () => {
    const summary = summarizeInvoiceVat(
      [
        { rate: 11, amount: 400 },
        { rate: 11, amount: 37 },
        { rate: 21, amount: 90 },
      ],
      { enabled: true, pricesIncludeVat: true },
    );
    expect(summary.groups).toEqual([
      { rate: 11, net: 393.69, vat: 43.31, gross: 437 },
      { rate: 21, net: 74.38, vat: 15.62, gross: 90 },
    ]);
    expect(summary.total).toBe(527);
    expect(summary.vat_amount).toBe(58.93);
    expect(summary.subtotal_net).toBe(468.07);
  });

  it("puts everything at zero when the property charges no VAT", () => {
    const summary = summarizeInvoiceVat(
      [
        { rate: 11, amount: 400 },
        { rate: 21, amount: 90 },
      ],
      { enabled: false, pricesIncludeVat: true },
    );
    expect(summary.groups).toHaveLength(1);
    expect(summary.vat_amount).toBe(0);
    expect(summary.total).toBe(490);
  });

  it("shows each line's rate and the VAT of each rate on the final invoice", () => {
    const document = buildAllocatedInvoiceDocument({
      series: "CE",
      invoice_number: 7,
      display_number: "CE-0007",
      issued_at: "2026-12-11T10:00:00Z",
      seller_name: "Casa Test",
      seller_cui: "RO123",
      seller_reg_com: null,
      seller_address: null,
      buyer_name: "Ana Pop",
      buyer_email: "ana@example.com",
      buyer_phone: null,
      check_in: "2026-12-09",
      check_out: "2026-12-11",
      country: "RO",
      vat_enabled: true,
      vat_rate: 11,
      prices_include_vat: true,
      target_amount: 400,
      invoice_kind: "final",
      charges: [
        {
          charge_id: "a",
          description: "Ciorbă",
          quantity: 2,
          unit_price: 18.5,
          amount: 37,
          vat_rate: 11,
        },
        {
          charge_id: "b",
          description: "Vin roșu",
          quantity: 1,
          unit_price: 90,
          amount: 90,
          vat_rate: 21,
        },
      ],
    });
    expect(document.lines.map((line) => [line.line_total, line.vat_rate])).toEqual([
      [400, 11],
      [37, 11],
      [90, 21],
    ]);
    expect(document.lines.slice(1).map((line) => line.charge_id)).toEqual(["a", "b"]);
    expect(document.total).toBe(527);
    expect(document.vat_breakdown?.map((group) => group.rate)).toEqual([11, 21]);
    expect(document.vat_amount).toBe(58.93);
  });
});
