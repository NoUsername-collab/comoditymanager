import { describe, expect, it } from "vitest";
import type { MenuCategory, MenuItem } from "@/domain/menu/types";
import {
  buildGuestOrder,
  canOrderNow,
  clockIn,
  dishVatRate,
  guestCanCancel,
  isServedAt,
  orderFromRow,
  orderTotal,
} from "../order";

function item(id: string, change: Partial<MenuItem> = {}): MenuItem {
  return {
    id,
    name: { ro: `Fel ${id}` },
    description: {},
    priceMinor: 2500,
    mediaAssetId: null,
    allergens: [],
    tags: [],
    available: true,
    visible: true,
    vatRate: null,
    ...change,
  };
}

function category(id: string, items: MenuItem[], change: Partial<MenuCategory> = {}): MenuCategory {
  return {
    id,
    name: { ro: `Categoria ${id}` },
    note: {},
    servedFrom: null,
    servedUntil: null,
    visible: true,
    vatRate: null,
    items,
    ...change,
  };
}

const options = { foodVatRate: 11, now: "13:00" };

describe("isServedAt", () => {
  it("serves all day without hours", () => {
    expect(isServedAt({ servedFrom: null, servedUntil: null }, "03:00")).toBe(true);
  });

  it("serves from the first minute up to, not including, the last", () => {
    const lunch = { servedFrom: "12:00", servedUntil: "15:00" };
    expect(isServedAt(lunch, "11:59")).toBe(false);
    expect(isServedAt(lunch, "12:00")).toBe(true);
    expect(isServedAt(lunch, "14:59")).toBe(true);
    expect(isServedAt(lunch, "15:00")).toBe(false);
  });

  it("handles hours that cross midnight", () => {
    const bar = { servedFrom: "20:00", servedUntil: "02:00" };
    expect(isServedAt(bar, "23:30")).toBe(true);
    expect(isServedAt(bar, "01:15")).toBe(true);
    expect(isServedAt(bar, "12:00")).toBe(false);
  });
});

describe("dishVatRate", () => {
  it("takes the dish's rate, else its category's, else the country's for food", () => {
    expect(dishVatRate({ vatRate: 21 }, { vatRate: 11 }, 9)).toBe(21);
    expect(dishVatRate({ vatRate: null }, { vatRate: 21 }, 11)).toBe(21);
    expect(dishVatRate({ vatRate: null }, { vatRate: null }, 11)).toBe(11);
  });

  it("keeps a rate of zero rather than falling through", () => {
    expect(dishVatRate({ vatRate: 0 }, { vatRate: 21 }, 11)).toBe(0);
  });
});

describe("buildGuestOrder", () => {
  const menu = [
    category("food", [item("soup", { priceMinor: 1850 }), item("steak", { priceMinor: 6200 })]),
    category("wine", [item("red", { priceMinor: 9000 })], { vatRate: 21 }),
  ];

  it("prices each line from the menu, with its VAT rate", () => {
    const result = buildGuestOrder(
      menu,
      [
        { itemId: "soup", quantity: 2 },
        { itemId: "red", quantity: 1 },
      ],
      options,
    );
    expect(result).toEqual({
      ok: true,
      items: [
        { menuItemId: "soup", name: { ro: "Fel soup" }, quantity: 2, unitPrice: 18.5, vatRate: 11 },
        { menuItemId: "red", name: { ro: "Fel red" }, quantity: 1, unitPrice: 90, vatRate: 21 },
      ],
      total: 127,
    });
  });

  it("makes the same dish twice one line", () => {
    const result = buildGuestOrder(
      menu,
      [
        { itemId: "soup", quantity: 1 },
        { itemId: "soup", quantity: 2 },
      ],
      options,
    );
    expect(result.ok && result.items).toHaveLength(1);
    expect(result.ok && result.items[0]?.quantity).toBe(3);
  });

  it("refuses an empty cart, ignoring lines of zero", () => {
    expect(buildGuestOrder(menu, [], options)).toEqual({ ok: false, error: { code: "empty" } });
    expect(buildGuestOrder(menu, [{ itemId: "soup", quantity: 0 }], options)).toEqual({
      ok: false,
      error: { code: "empty" },
    });
  });

  it("refuses a dish that is not on the menu or is hidden", () => {
    const hidden = [category("food", [item("soup", { visible: false })])];
    expect(buildGuestOrder(menu, [{ itemId: "x", quantity: 1 }], options)).toEqual({
      ok: false,
      error: { code: "unknown" },
    });
    expect(buildGuestOrder(hidden, [{ itemId: "soup", quantity: 1 }], options)).toEqual({
      ok: false,
      error: { code: "unknown" },
    });
  });

  it("refuses a dish without a price, or not available today", () => {
    const noPrice = [category("food", [item("bread", { priceMinor: null })])];
    const soldOut = [category("food", [item("soup", { available: false })])];
    expect(buildGuestOrder(noPrice, [{ itemId: "bread", quantity: 1 }], options)).toEqual({
      ok: false,
      error: { code: "notPriced", name: { ro: "Fel bread" } },
    });
    expect(buildGuestOrder(soldOut, [{ itemId: "soup", quantity: 1 }], options)).toEqual({
      ok: false,
      error: { code: "unavailable", name: { ro: "Fel soup" } },
    });
  });

  it("refuses a dish outside its category's hours, saying when it is served", () => {
    const breakfast = [
      category("breakfast", [item("eggs")], { servedFrom: "08:00", servedUntil: "10:30" }),
    ];
    expect(buildGuestOrder(breakfast, [{ itemId: "eggs", quantity: 1 }], options)).toEqual({
      ok: false,
      error: {
        code: "closed",
        name: { ro: "Categoria breakfast" },
        from: "08:00",
        until: "10:30",
      },
    });
  });

  it("refuses more of one dish than a guest may order at once", () => {
    expect(buildGuestOrder(menu, [{ itemId: "soup", quantity: 21 }], options)).toEqual({
      ok: false,
      error: { code: "tooMany" },
    });
  });
});

describe("orders", () => {
  it("adds up lines in money, without float drift", () => {
    expect(
      orderTotal([
        { quantity: 3, unitPrice: 0.1 },
        { quantity: 1, unitPrice: 0.2 },
      ]),
    ).toBe(0.5);
  });

  it("reads a row, dropping lines it cannot read", () => {
    const order = orderFromRow({
      id: "o1",
      booking_id: "b1",
      status: "preparing",
      items: [
        {
          menuItemId: "soup",
          name: { ro: "Ciorbă", xx: "?" },
          quantity: 2,
          unitPrice: 18.5,
          vatRate: 11,
        },
        { menuItemId: "bad", quantity: "many" },
      ],
      total: "37",
      note: null,
      created_at: "2026-12-10T12:00:00Z",
      handled_at: null,
    });
    expect(order.status).toBe("preparing");
    expect(order.items).toEqual([
      { menuItemId: "soup", name: { ro: "Ciorbă" }, quantity: 2, unitPrice: 18.5, vatRate: 11 },
    ]);
    expect(order.total).toBe(37);
    expect(order.note).toBe("");
  });

  it("lets a guest call back an order only while nobody has started on it", () => {
    expect(guestCanCancel({ status: "pending" })).toBe(true);
    expect(guestCanCancel({ status: "preparing" })).toBe(false);
  });

  it("lets a stay order between check-in and check-out", () => {
    expect(canOrderNow({ checkedInAt: null, checkedOutAt: null })).toBe(false);
    expect(canOrderNow({ checkedInAt: "2026-12-09T14:00:00Z", checkedOutAt: null })).toBe(true);
    expect(
      canOrderNow({ checkedInAt: "2026-12-09T14:00:00Z", checkedOutAt: "2026-12-10T10:00:00Z" }),
    ).toBe(false);
  });

  it("reads the property's clock in its time zone", () => {
    const at = new Date("2026-12-10T22:30:00Z");
    expect(clockIn("Europe/Bucharest", at)).toBe("00:30");
    expect(clockIn("UTC", at)).toBe("22:30");
  });
});
