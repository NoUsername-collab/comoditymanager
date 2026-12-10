import type { StayPricingRules } from "@/domain/settings/booking-rules";
import {
  computeVatBreakdown,
  getCountryFiscalProfile,
  resolveInvoiceVatRate,
  type FiscalCurrency,
  type TenantCountry,
} from "@/domain/fiscal/country-fiscal-profile";
import { computeRoomStayPricing, type RoomStayPricingLine } from "@/domain/pricing/nightly-rates";
import { stayNightCount } from "@/lib/stay-dates";
import type { InvoiceKind } from "./invoice-allocation";

type IssuedInvoiceLine = {
  description: string;
  quantity: number;
  unit_price: number;
  line_total: number;
  room_id: string | null;
  /** The line's VAT rate (absent on invoices issued before rates per line). */
  vat_rate?: number;
  /** The stay charge this line bills (migration 133). */
  charge_id?: string;
  meta?: {
    nights?: Array<{
      date: string;
      rate: number;
      weekend?: boolean;
      season?: string | null;
    }>;
  };
};

export type IssuedInvoiceDocument = {
  series: string;
  invoice_number: number;
  display_number: string;
  issued_at: string;
  seller_name: string;
  seller_cui: string | null;
  seller_reg_com: string | null;
  seller_address: string | null;
  buyer_name: string;
  buyer_email: string;
  buyer_phone: string | null;
  check_in: string;
  check_out: string;
  nights: number;
  lines: IssuedInvoiceLine[];
  subtotal: number;
  subtotal_net: number;
  vat_rate: number;
  vat_amount: number;
  /** VAT per rate; absent on invoices issued before rates per line, which had one rate. */
  vat_breakdown?: InvoiceVatGroup[];
  total: number;
  currency: FiscalCurrency;
  prices_include_vat: boolean;
  uses_recorded_total: boolean;
  legal_note: string;
};

const LEGAL_NOTE_RO =
  "Document fiscal emis din Zalmox. Nu înlocuiește integrarea e-Factura ANAF până la activarea modulului dedicat.";
const LEGAL_NOTE_EN =
  "Fiscal document issued from Zalmox. Does not replace official fiscal integration until enabled.";
const LEGAL_NOTE_BG =
  "Fiscal document issued from Zalmox. Does not replace official fiscal integration for Bulgaria.";

function buildLegalNote(locale: "ro" | "en" | "bg", country: TenantCountry): string {
  if (locale === "en") return LEGAL_NOTE_EN;
  if (locale === "bg") return LEGAL_NOTE_BG;
  if (country === "MD") {
    return "Document fiscal emis din Zalmox. Nu înlocuiește integrarea cu SFS / casa de marcat.";
  }
  if (country === "BG") {
    return "Document fiscal emis din Zalmox. Nu înlocuiește integrarea NRA / e-facturare.";
  }
  return LEGAL_NOTE_RO;
}

function buildLineFromRoomPricing(
  room: {
    room_id: string;
    room_name: string;
    building_name: string;
  },
  pricing: RoomStayPricingLine,
): IssuedInvoiceLine {
  const description = `${room.room_name} (${room.building_name}) — cazare`;
  const nights = pricing.nights.length;
  const unit = nights > 0 ? Math.round((pricing.line_total / nights) * 100) / 100 : 0;

  return {
    description,
    quantity: nights,
    unit_price: unit,
    line_total: pricing.line_total,
    room_id: room.room_id,
    meta: {
      nights: pricing.nights.map((n) => ({
        date: n.date,
        rate: n.applied_rate,
        weekend: n.weekend_applied,
        season: n.season_name,
      })),
    },
  };
}

const EXTRA_LINE_LABELS: Record<"ro" | "en" | "bg", { extraBed: string; cot: string }> = {
  ro: { extraBed: "Pat suplimentar", cot: "Pătuț bebeluș" },
  en: { extraBed: "Extra bed", cot: "Baby cot" },
  bg: { extraBed: "Допълнително легло", cot: "Бебешка кошара" },
};

/** One line per charged extra (extra beds, cots): quantity = items × nights. */
function buildExtraLines(
  usage: { extraBeds: number; cots: number } | undefined,
  nights: number,
  rules: StayPricingRules | null | undefined,
  locale: "ro" | "en" | "bg",
): IssuedInvoiceLine[] {
  if (!usage || nights <= 0) return [];
  const labels = EXTRA_LINE_LABELS[locale];
  const items: { description: string; count: number; fee: number }[] = [
    { description: labels.extraBed, count: usage.extraBeds, fee: rules?.extraBedFee ?? 0 },
    { description: labels.cot, count: usage.cots, fee: rules?.cotFee ?? 0 },
  ];
  return items
    .filter((item) => item.count > 0 && item.fee > 0)
    .map((item) => {
      const quantity = item.count * nights;
      return {
        description: item.description,
        quantity,
        unit_price: item.fee,
        line_total: Math.round(quantity * item.fee * 100) / 100,
        room_id: null,
      };
    });
}

const INVOICE_KIND_LINE_RO: Record<InvoiceKind, string> = {
  advance: "Cazare — avans",
  partial: "Cazare — factură parțială",
  final: "Cazare",
  credit_note: "Cazare — notă de credit",
};

const INVOICE_KIND_LINE_EN: Record<InvoiceKind, string> = {
  advance: "Accommodation — advance",
  partial: "Accommodation — partial invoice",
  final: "Accommodation",
  credit_note: "Accommodation — credit note",
};

function invoiceKindLineDescription(kind: InvoiceKind, locale: "ro" | "en" | "bg"): string {
  if (locale === "en" || locale === "bg") {
    return INVOICE_KIND_LINE_EN[kind];
  }
  return INVOICE_KIND_LINE_RO[kind];
}

const LEGAL_NOTE_PROFORMA_RO =
  "Document proformă — nu are valoare fiscală până la conversia în factură. Emis din Zalmox.";
const LEGAL_NOTE_PROFORMA_EN =
  "Proforma document — not a fiscal invoice until converted. Issued from Zalmox.";
const LEGAL_NOTE_PROFORMA_BG =
  "Proforma document — not a fiscal invoice until converted. Issued from Zalmox.";

function buildProformaLegalNote(locale: "ro" | "en" | "bg"): string {
  if (locale === "en") return LEGAL_NOTE_PROFORMA_EN;
  if (locale === "bg") return LEGAL_NOTE_PROFORMA_BG;
  return LEGAL_NOTE_PROFORMA_RO;
}

const PROFORMA_LINE_RO = "Cazare — proformă";
const PROFORMA_LINE_EN = "Accommodation — proforma";

function proformaLineDescription(locale: "ro" | "en" | "bg"): string {
  if (locale === "en" || locale === "bg") return PROFORMA_LINE_EN;
  return PROFORMA_LINE_RO;
}

/** A charge on the stay's bill (migration 133) as an invoice lists it. */
export type InvoiceChargeInput = {
  charge_id: string;
  description: string;
  quantity: number;
  unit_price: number;
  amount: number;
  vat_rate: number;
};

/** VAT of all lines at one rate. */
export type InvoiceVatGroup = { rate: number; net: number; vat: number; gross: number };

type InvoiceVatInput = {
  country?: TenantCountry;
  vat_enabled?: boolean;
  vat_rate?: number | null;
  prices_include_vat?: boolean;
};

type InvoiceHeaderInput = {
  series: string;
  invoice_number: number;
  display_number: string;
  issued_at?: string;
  seller_name: string;
  seller_cui: string | null;
  seller_reg_com: string | null;
  seller_address: string | null;
  buyer_name: string;
  buyer_email: string;
  buyer_phone: string | null;
  check_in: string;
  check_out: string;
  locale?: "ro" | "en" | "bg";
};

const roundMoney = (value: number) => Math.round(value * 100) / 100;

/**
 * Totals with VAT worked out once per rate: the room at the accommodation
 * rate, each charge at its own (food, alcohol). Amounts are what the lines
 * say: with VAT in them when prices include VAT, before VAT otherwise. Not
 * registered for VAT: everything at 0.
 */
export function summarizeInvoiceVat(
  parts: Array<{ rate: number; amount: number }>,
  options: { enabled: boolean; pricesIncludeVat: boolean },
): {
  groups: InvoiceVatGroup[];
  subtotal: number;
  subtotal_net: number;
  vat_amount: number;
  total: number;
} {
  const byRate = new Map<number, number>();
  for (const part of parts) {
    const rate = options.enabled ? part.rate : 0;
    byRate.set(rate, roundMoney((byRate.get(rate) ?? 0) + part.amount));
  }
  const groups = [...byRate.entries()].map(([rate, amount]) => {
    const b = computeVatBreakdown(amount, rate, options);
    return { rate: b.rate, net: b.net, vat: b.vat, gross: b.gross };
  });
  const total = roundMoney(groups.reduce((sum, g) => sum + g.gross, 0));
  return {
    groups,
    subtotal: total,
    subtotal_net: roundMoney(groups.reduce((sum, g) => sum + g.net, 0)),
    vat_amount: roundMoney(groups.reduce((sum, g) => sum + g.vat, 0)),
    total,
  };
}

function chargeLine(charge: InvoiceChargeInput, enabled: boolean): IssuedInvoiceLine {
  return {
    description: charge.description,
    quantity: charge.quantity,
    unit_price: charge.unit_price,
    line_total: roundMoney(charge.amount),
    room_id: null,
    vat_rate: enabled ? charge.vat_rate : 0,
    charge_id: charge.charge_id,
  };
}

/**
 * The document: the accommodation lines (worth `accommodationAmount` at the
 * accommodation rate) and the charges, each at its rate.
 */
function assembleDocument(
  input: InvoiceHeaderInput & InvoiceVatInput,
  accommodation: { lines: IssuedInvoiceLine[]; amount: number },
  charges: InvoiceChargeInput[],
  extra: { uses_recorded_total: boolean; legal_note: string },
): IssuedInvoiceDocument {
  const country = input.country ?? "RO";
  const profile = getCountryFiscalProfile(country);
  const enabled = input.vat_enabled ?? true;
  const accommodationRate = resolveInvoiceVatRate(country, input.vat_rate);
  const pricesIncludeVat = input.prices_include_vat ?? true;
  const options = { enabled, pricesIncludeVat };
  const roomRate = enabled ? accommodationRate : 0;

  const lines = [
    ...accommodation.lines.map((line) => ({ ...line, vat_rate: roomRate })),
    ...charges.map((charge) => chargeLine(charge, enabled)),
  ];
  const summary = summarizeInvoiceVat(
    [
      ...(accommodation.amount > 0
        ? [{ rate: accommodationRate, amount: accommodation.amount }]
        : []),
      ...charges.map((charge) => ({ rate: charge.vat_rate, amount: charge.amount })),
    ],
    options,
  );

  return {
    series: input.series,
    invoice_number: input.invoice_number,
    display_number: input.display_number,
    issued_at: input.issued_at ?? new Date().toISOString(),
    seller_name: input.seller_name,
    seller_cui: input.seller_cui,
    seller_reg_com: input.seller_reg_com,
    seller_address: input.seller_address,
    buyer_name: input.buyer_name,
    buyer_email: input.buyer_email,
    buyer_phone: input.buyer_phone,
    check_in: input.check_in,
    check_out: input.check_out,
    nights: stayNightCount(input.check_in, input.check_out),
    lines,
    subtotal: summary.subtotal,
    subtotal_net: summary.subtotal_net,
    vat_rate: roomRate,
    vat_amount: summary.vat_amount,
    vat_breakdown: summary.groups,
    total: summary.total,
    currency: profile.currency,
    prices_include_vat: pricesIncludeVat,
    uses_recorded_total: extra.uses_recorded_total,
    legal_note: extra.legal_note,
  };
}

/** One accommodation line worth `amount`, or none when the room is not on this document. */
function amountLine(description: string, amount: number): IssuedInvoiceLine[] {
  const value = roundMoney(amount);
  if (value <= 0) return [];
  return [{ description, quantity: 1, unit_price: value, line_total: value, room_id: null }];
}

export function buildProformaDocument(
  input: InvoiceHeaderInput &
    InvoiceVatInput & {
      /** The accommodation part of the proforma. */
      target_amount: number;
      charges?: InvoiceChargeInput[];
    },
): IssuedInvoiceDocument {
  const locale = input.locale ?? "ro";
  return assembleDocument(
    input,
    {
      lines: amountLine(proformaLineDescription(locale), input.target_amount),
      amount: roundMoney(input.target_amount),
    },
    input.charges ?? [],
    { uses_recorded_total: true, legal_note: buildProformaLegalNote(locale) },
  );
}

export function buildAllocatedInvoiceDocument(
  input: InvoiceHeaderInput &
    InvoiceVatInput & {
      /** The accommodation part of the invoice. */
      target_amount: number;
      invoice_kind: InvoiceKind;
      charges?: InvoiceChargeInput[];
    },
): IssuedInvoiceDocument {
  const locale = input.locale ?? "ro";
  return assembleDocument(
    input,
    {
      lines: amountLine(
        invoiceKindLineDescription(input.invoice_kind, locale),
        input.target_amount,
      ),
      amount: roundMoney(input.target_amount),
    },
    input.charges ?? [],
    { uses_recorded_total: true, legal_note: buildLegalNote(locale, input.country ?? "RO") },
  );
}

export function buildIssuedInvoiceDocument(
  input: InvoiceHeaderInput &
    InvoiceVatInput & {
      total_price: number | null;
      rooms: Array<{
        room_id: string;
        room_name: string;
        building_name: string;
        price_per_night: number;
      }>;
      pricing_rules?: StayPricingRules | null;
      /** Extra beds and cots the stay uses, invoiced when the property charges for them. */
      usage?: { extraBeds: number; cots: number };
      charges?: InvoiceChargeInput[];
    },
): IssuedInvoiceDocument {
  const roomLines = input.rooms.map((room) =>
    buildLineFromRoomPricing(
      room,
      computeRoomStayPricing(room, input.check_in, input.check_out, input.pricing_rules),
    ),
  );
  const lines = [
    ...roomLines,
    ...buildExtraLines(
      input.usage,
      stayNightCount(input.check_in, input.check_out),
      input.pricing_rules,
      input.locale ?? "ro",
    ),
  ];
  const linesTotal = roundMoney(lines.reduce((sum, line) => sum + line.line_total, 0));
  const uses_recorded_total = input.total_price != null && input.total_price > 0;
  const accommodationAmount = uses_recorded_total ? input.total_price! : linesTotal;

  return assembleDocument(input, { lines, amount: accommodationAmount }, input.charges ?? [], {
    uses_recorded_total,
    legal_note: buildLegalNote(input.locale ?? "ro", input.country ?? "RO"),
  });
}

export function formatInvoiceMoney(
  amount: number,
  currency: FiscalCurrency,
  locale = "ro-RO",
): string {
  const tag =
    currency === "BGN"
      ? locale.startsWith("bg")
        ? "bg-BG"
        : "en-GB"
      : currency === "MDL"
        ? "ro-MD"
        : locale.startsWith("en")
          ? "en-GB"
          : "ro-RO";

  return new Intl.NumberFormat(tag, {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}
