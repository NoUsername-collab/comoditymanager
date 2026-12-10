import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { MediaAsset } from "@/domain/media/types";
import { draftToMenu, menuToDraft, moveInList, newMenuCategory, newMenuItem } from "../draft";
import { guestMenuView } from "../guest-view";
import { parseMenu } from "../schema";
import {
  formatMenuPrice,
  MENU_ALLERGENS,
  MENU_TAGS,
  menuFromRows,
  menuPriceInput,
  parseMenuPrice,
  pickMenuText,
  type MenuCategory,
} from "../types";

const CAT = "11111111-1111-4111-8111-111111111111";
const DISH = "22222222-2222-4222-8222-222222222222";
const DISH2 = "33333333-3333-4333-8333-333333333333";
const PHOTO = "44444444-4444-4444-8444-444444444444";

function menu(): MenuCategory[] {
  return [
    {
      id: CAT,
      name: { ro: "Mic dejun", en: "Breakfast" },
      note: { ro: "Inclus în preț" },
      servedFrom: "08:00",
      servedUntil: "10:30",
      visible: true,
      vatRate: null,
      items: [
        {
          id: DISH,
          name: { ro: "Omletă" },
          description: { ro: "Trei ouă", en: "Three eggs" },
          priceMinor: 2550,
          mediaAssetId: PHOTO,
          allergens: ["eggs", "milk"],
          tags: ["vegetarian"],
          available: true,
          visible: true,
          vatRate: null,
        },
        {
          id: DISH2,
          name: { ro: "Clătite" },
          description: {},
          priceMinor: null,
          mediaAssetId: null,
          allergens: [],
          tags: [],
          available: false,
          visible: true,
          vatRate: null,
        },
      ],
    },
  ];
}

describe("menu prices", () => {
  it("reads a price the way owners type it", () => {
    expect(parseMenuPrice("25")).toBe(2500);
    expect(parseMenuPrice("12,5")).toBe(1250);
    expect(parseMenuPrice("12.50")).toBe(1250);
    expect(parseMenuPrice("1 250,00")).toBe(125000);
    expect(parseMenuPrice("  ")).toBeNull();
  });

  it("refuses what is not a price", () => {
    for (const bad of ["abc", "12,345", "-5", "1.2.3", "12 lei", "99999999"]) {
      expect(parseMenuPrice(bad)).toBe("invalid");
    }
  });

  it("gives a price back as it is edited, and formats it for guests", () => {
    expect(menuPriceInput(2500)).toBe("25");
    expect(menuPriceInput(1250)).toBe("12,50");
    expect(menuPriceInput(1205, ".")).toBe("12.05");
    expect(menuPriceInput(null)).toBe("");
    expect(formatMenuPrice(2500, "RON", "ro")).toMatch(/^25\sRON$/);
    expect(formatMenuPrice(1250, "EUR", "en")).toBe("€12.50");
  });
});

describe("menu texts", () => {
  it("shows the guest's language, else the site's main one, else any", () => {
    const text = { ro: "Ciorbă", en: "Soup" };
    expect(pickMenuText(text, "en", "ro")).toBe("Soup");
    expect(pickMenuText(text, "bg", "ro")).toBe("Ciorbă");
    expect(pickMenuText({ bg: "Супа" }, "en", "ro")).toBe("Супа");
    expect(pickMenuText({}, "ro")).toBe("");
  });
});

describe("the menu from its rows", () => {
  it("keeps the order, trims the clock and drops unknown marks", () => {
    const result = menuFromRows(
      [
        { id: "b", name: { ro: "Cină" }, sort_order: 1, served_from: null, served_until: null },
        {
          id: "a",
          name: { ro: "Mic dejun" },
          sort_order: 0,
          served_from: "08:00:00",
          served_until: "10:30:00",
        },
      ],
      [
        {
          id: "x",
          category_id: "a",
          name: { ro: "Ouă" },
          sort_order: 1,
          allergens: ["eggs", "plutonium"],
          tags: ["vegan"],
          price_minor: 1500,
        },
        { id: "y", category_id: "a", name: { ro: "Pâine" }, sort_order: 0, price_minor: null },
        { id: "z", category_id: "gone", name: { ro: "Orfan" }, sort_order: 0 },
      ],
    );
    expect(result.map((c) => c.id)).toEqual(["a", "b"]);
    expect(result[0]!.servedFrom).toBe("08:00");
    expect(result[0]!.items.map((i) => i.id)).toEqual(["y", "x"]);
    expect(result[0]!.items[1]!.allergens).toEqual(["eggs"]);
    expect(result[0]!.items[0]!.priceMinor).toBeNull();
  });
});

describe("saving the menu", () => {
  it("takes a well-formed menu", () => {
    const parsed = parseMenu(menu());
    expect(parsed.ok).toBe(true);
  });

  it("says which dish has no name", () => {
    const bad = menu();
    bad[0]!.items[1]!.name = { ro: "   " };
    const parsed = parseMenu(bad);
    expect(parsed).toMatchObject({ ok: false, error: "itemName", path: [0, "items", 1, "name"] });
  });

  it("asks for both hours or neither, and not the same one twice", () => {
    expect(parseMenu([{ ...menu()[0]!, servedUntil: null }])).toMatchObject({
      ok: false,
      error: "hoursBoth",
    });
    expect(parseMenu([{ ...menu()[0]!, servedUntil: "08:00" }])).toMatchObject({
      ok: false,
      error: "hoursSame",
    });
  });

  it("refuses unknown allergens, a dish twice and ids that are not ids", () => {
    const allergen = menu();
    (allergen[0]!.items[0]!.allergens as string[]).push("plutonium");
    expect(parseMenu(allergen).ok).toBe(false);

    const twice = menu();
    twice[0]!.items[1]!.id = DISH;
    expect(parseMenu(twice)).toMatchObject({ ok: false, error: "duplicateId" });

    expect(parseMenu([{ ...menu()[0]!, id: "1; drop table" }]).ok).toBe(false);
  });

  it("drops empty languages and repeated marks", () => {
    const repeated = menu();
    repeated[0]!.name = { ro: "Mic dejun", en: "  ", bg: "" };
    repeated[0]!.items[0]!.allergens = ["eggs", "eggs"];
    const parsed = parseMenu(repeated);
    expect(parsed.ok && parsed.menu[0]!.name).toEqual({ ro: "Mic dejun" });
    expect(parsed.ok && parsed.menu[0]!.items[0]!.allergens).toEqual(["eggs"]);
  });
});

describe("the editor's draft", () => {
  it("goes back to the same menu", () => {
    expect(draftToMenu(menuToDraft(menu()))).toEqual({ ok: true, menu: menu() });
  });

  it("points at the dish whose price is not a price", () => {
    const draft = menuToDraft(menu());
    draft[0]!.items[1]!.price = "doi lei";
    expect(draftToMenu(draft)).toEqual({
      ok: false,
      badPrice: { categoryId: CAT, itemId: DISH2 },
    });
  });

  it("starts new categories and dishes empty, and moves entries within bounds", () => {
    expect(newMenuCategory("c", { ro: "Cină" }, { from: "18:00", until: "22:00" })).toMatchObject({
      servedFrom: "18:00",
      servedUntil: "22:00",
      items: [],
    });
    expect(newMenuItem("i")).toMatchObject({ price: "", available: true, visible: true });
    expect(moveInList([1, 2, 3], 0, 1)).toEqual([2, 1, 3]);
    expect(moveInList([1, 2, 3], 0, -1)).toEqual([1, 2, 3]);
    expect(moveInList([1, 2, 3], 2, 1)).toEqual([1, 2, 3]);
  });
});

describe("the menu guests see", () => {
  const photo = {
    id: PHOTO,
    url: "https://x.supabase.co/omleta.webp",
    focalX: 0.5,
    focalY: 0.25,
  } as MediaAsset;

  it("is in their language, priced, with its photo, and marks what is off today", () => {
    const [section] = guestMenuView(menu(), [photo], {
      locale: "en",
      primaryLocale: "ro",
      currency: "RON",
    });
    expect(section).toMatchObject({
      name: "Breakfast",
      note: "Inclus în preț",
      hours: "08:00–10:30",
    });
    expect(section!.dishes[0]).toMatchObject({
      name: "Omletă",
      description: "Three eggs",
      photo: { url: photo.url, position: "50% 25%" },
      allergens: ["eggs", "milk"],
    });
    expect(section!.dishes[0]!.price).toMatch(/25\.50/);
    expect(section!.dishes[1]).toMatchObject({ price: null, available: false, photo: null });
  });

  it("leaves out hidden dishes, and categories with nothing left to show", () => {
    const hidden = menu();
    hidden[0]!.items.forEach((item) => (item.visible = false));
    expect(
      guestMenuView(hidden, [], { locale: "ro", primaryLocale: "ro", currency: "RON" }),
    ).toEqual([]);
    const off = menu();
    off[0]!.visible = false;
    expect(guestMenuView(off, [], { locale: "ro", primaryLocale: "ro", currency: "RON" })).toEqual(
      [],
    );
  });
});

describe("menu words", () => {
  const messages = Object.fromEntries(
    ["ro", "en", "bg"].map((l) => [l, JSON.parse(readFileSync(`messages/${l}.json`, "utf8"))]),
  );

  it("name every allergen and mark in every language, for staff and for guests", () => {
    for (const [locale, m] of Object.entries(messages)) {
      const staff = m.admin.pages.settings.menu;
      const guest = m.guestApp.menu;
      for (const a of MENU_ALLERGENS) {
        expect(staff.allergen[a], `${locale} staff ${a}`).toBeTruthy();
        expect(guest.allergen[a], `${locale} guest ${a}`).toBeTruthy();
      }
      for (const tag of MENU_TAGS) {
        expect(staff.tag[tag], `${locale} staff ${tag}`).toBeTruthy();
        expect(guest.tag[tag], `${locale} guest ${tag}`).toBeTruthy();
      }
      for (const key of Object.keys(messages.ro.admin.pages.settings.menu.errors)) {
        expect(staff.errors[key], `${locale} error ${key}`).toBeTruthy();
      }
    }
  });
});
