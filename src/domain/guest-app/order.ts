import { roundMoney } from "@/domain/payments/ledger";
import type { MenuCategory, MenuItem, MenuText } from "@/domain/menu/types";

/*
 * A guest's order from the menu (migration 133). Prices and VAT rates are
 * always taken from the menu as it is when the order is sent, never from what
 * the guest's phone says; the order keeps them, so a later price change does
 * not change what was ordered.
 */

export const GUEST_ORDER_STATUSES = ["pending", "preparing", "delivered", "cancelled"] as const;
export type GuestOrderStatus = (typeof GUEST_ORDER_STATUSES)[number];

export const ORDER_MAX_LINES = 30;
export const ORDER_MAX_QUANTITY = 20;
export const ORDER_NOTE_MAX = 400;
/** Open orders one stay may have at once, so a mistake cannot flood the kitchen. */
export const ORDER_MAX_OPEN = 5;

export type GuestOrderLine = {
  menuItemId: string;
  name: MenuText;
  quantity: number;
  /** In the property's currency, major units (lei, euro). */
  unitPrice: number;
  vatRate: number;
};

export type GuestOrder = {
  id: string;
  bookingId: string;
  status: GuestOrderStatus;
  items: GuestOrderLine[];
  total: number;
  note: string;
  createdAt: string;
  handledAt: string | null;
};

/** An order as staff see it, with whose stay it is. */
export type StaffGuestOrder = GuestOrder & {
  guestName: string;
  roomLabels: string[];
};

export type CartLine = { itemId: string; quantity: number };

export type BuildOrderError =
  | { code: "empty" }
  | { code: "tooMany" }
  | { code: "unknown" }
  | { code: "unavailable"; name: MenuText }
  | { code: "notPriced"; name: MenuText }
  | { code: "closed"; name: MenuText; from: string; until: string };

/** Minutes since midnight of an "HH:MM" clock. */
function minutes(clock: string): number {
  const [h, m] = clock.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

/** Whether a category is served at `now` ("HH:MM", the property's time); hours may cross midnight. */
export function isServedAt(
  category: Pick<MenuCategory, "servedFrom" | "servedUntil">,
  now: string,
): boolean {
  if (!category.servedFrom || !category.servedUntil) return true;
  const from = minutes(category.servedFrom);
  const until = minutes(category.servedUntil);
  const at = minutes(now);
  return from < until ? at >= from && at < until : at >= from || at < until;
}

/** The rate a dish is charged at: its own, else its category's, else the country's for food. */
export function dishVatRate(
  item: Pick<MenuItem, "vatRate">,
  category: Pick<MenuCategory, "vatRate">,
  foodVatRate: number,
): number {
  return item.vatRate ?? category.vatRate ?? foodVatRate;
}

/** Whether a guest can put a dish in their order at all: shown, named and priced. */
export function isOrderable(category: MenuCategory, item: MenuItem): boolean {
  return category.visible && item.visible && item.priceMinor != null;
}

/**
 * The order a cart makes, from the menu as it is now: the same dish twice is
 * one line, every dish must be shown, available, priced and served now.
 */
export function buildGuestOrder(
  menu: MenuCategory[],
  cart: CartLine[],
  options: { foodVatRate: number; now: string },
): { ok: true; items: GuestOrderLine[]; total: number } | { ok: false; error: BuildOrderError } {
  const merged = new Map<string, number>();
  for (const line of cart) {
    if (!Number.isInteger(line.quantity) || line.quantity < 1) continue;
    merged.set(line.itemId, (merged.get(line.itemId) ?? 0) + line.quantity);
  }
  if (merged.size === 0) return { ok: false, error: { code: "empty" } };
  if (merged.size > ORDER_MAX_LINES) return { ok: false, error: { code: "tooMany" } };

  const found = new Map<string, { category: MenuCategory; item: MenuItem }>();
  for (const category of menu) {
    for (const item of category.items) found.set(item.id, { category, item });
  }

  const items: GuestOrderLine[] = [];
  for (const [itemId, quantity] of merged) {
    const hit = found.get(itemId);
    if (!hit || !hit.category.visible || !hit.item.visible) {
      return { ok: false, error: { code: "unknown" } };
    }
    const { category, item } = hit;
    if (quantity > ORDER_MAX_QUANTITY) return { ok: false, error: { code: "tooMany" } };
    if (item.priceMinor == null)
      return { ok: false, error: { code: "notPriced", name: item.name } };
    if (!item.available) return { ok: false, error: { code: "unavailable", name: item.name } };
    if (!isServedAt(category, options.now)) {
      return {
        ok: false,
        error: {
          code: "closed",
          name: category.name,
          from: category.servedFrom ?? "",
          until: category.servedUntil ?? "",
        },
      };
    }
    items.push({
      menuItemId: item.id,
      name: item.name,
      quantity,
      unitPrice: item.priceMinor / 100,
      vatRate: dishVatRate(item, category, options.foodVatRate),
    });
  }

  return { ok: true, items, total: orderTotal(items) };
}

export function orderTotal(items: Pick<GuestOrderLine, "quantity" | "unitPrice">[]): number {
  return roundMoney(
    items.reduce((sum, line) => sum + roundMoney(line.quantity * line.unitPrice), 0),
  );
}

function isStatus(value: unknown): value is GuestOrderStatus {
  return typeof value === "string" && (GUEST_ORDER_STATUSES as readonly string[]).includes(value);
}

function lineFromJson(raw: unknown): GuestOrderLine | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const name: MenuText = {};
  if (r.name && typeof r.name === "object") {
    for (const [k, v] of Object.entries(r.name as Record<string, unknown>)) {
      if ((k === "ro" || k === "en" || k === "bg") && typeof v === "string") name[k] = v;
    }
  }
  const quantity = Number(r.quantity);
  const unitPrice = Number(r.unitPrice);
  if (!Number.isFinite(quantity) || !Number.isFinite(unitPrice)) return null;
  return {
    menuItemId: String(r.menuItemId ?? ""),
    name,
    quantity,
    unitPrice,
    vatRate: Number(r.vatRate ?? 0),
  };
}

export function orderFromRow(row: Record<string, unknown>): GuestOrder {
  const items = Array.isArray(row.items)
    ? row.items.map(lineFromJson).filter((l): l is GuestOrderLine => l != null)
    : [];
  return {
    id: String(row.id),
    bookingId: String(row.booking_id),
    status: isStatus(row.status) ? row.status : "pending",
    items,
    total: Number(row.total ?? 0),
    note: typeof row.note === "string" ? row.note : "",
    createdAt: String(row.created_at ?? ""),
    handledAt: typeof row.handled_at === "string" ? row.handled_at : null,
  };
}

export function isOpenOrder(order: Pick<GuestOrder, "status">): boolean {
  return order.status === "pending" || order.status === "preparing";
}

/** A guest can call an order back while nobody has started on it. */
export function guestCanCancel(order: Pick<GuestOrder, "status">): boolean {
  return order.status === "pending";
}

/** A stay can order while the guest is in: checked in, not yet out. */
export function canOrderNow(stay: { checkedInAt: string | null; checkedOutAt: string | null }) {
  return Boolean(stay.checkedInAt) && !stay.checkedOutAt;
}

/** The property's clock now, "HH:MM", in its time zone. */
export function clockIn(timeZone: string, at: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(at);
  const h = parts.find((p) => p.type === "hour")?.value ?? "00";
  const m = parts.find((p) => p.type === "minute")?.value ?? "00";
  return `${h}:${m}`;
}
