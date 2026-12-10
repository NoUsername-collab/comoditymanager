import { describe, expect, it } from "vitest";
import { computeVatBreakdown, resolveInvoiceVatRate } from "@/domain/fiscal/country-fiscal-profile";

describe("computeVatBreakdown", () => {
  it("takes the VAT out of the price the guest pays", () => {
    const result = computeVatBreakdown(108, 8, { enabled: true });
    expect(result.gross).toBe(108);
    expect(result.net).toBe(100);
    expect(result.vat).toBe(8);
  });

  it("never adds VAT on top of a price", () => {
    const result = computeVatBreakdown(600, 11, { enabled: true });
    expect(result.gross).toBe(600);
    expect(result.net).toBe(540.54);
    expect(result.vat).toBe(59.46);
  });

  it("returns zero VAT when disabled", () => {
    const result = computeVatBreakdown(250, 9, { enabled: false });
    expect(result.vat).toBe(0);
    expect(result.gross).toBe(250);
  });
});

describe("resolveInvoiceVatRate", () => {
  it("uses country default when unset", () => {
    expect(resolveInvoiceVatRate("MD", null)).toBe(8);
    expect(resolveInvoiceVatRate("BG", null)).toBe(9);
    expect(resolveInvoiceVatRate("RO", null)).toBe(11);
  });

  it("respects configured rate", () => {
    expect(resolveInvoiceVatRate("RO", 11)).toBe(11);
  });
});
