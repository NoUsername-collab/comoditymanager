import {
  menuPriceInput,
  parseMenuPrice,
  type MenuCategory,
  type MenuItem,
  type MenuText,
} from "./types";

/*
 * The menu as the editor holds it: prices as the owner types them, so "12,"
 * mid-typing is not lost; turned back into a menu when saved.
 */

export type MenuDraftItem = Omit<MenuItem, "priceMinor"> & { price: string };
export type MenuDraftCategory = Omit<MenuCategory, "items"> & { items: MenuDraftItem[] };

export function menuToDraft(menu: MenuCategory[], decimal: "," | "." = ","): MenuDraftCategory[] {
  return menu.map((category) => ({
    ...category,
    items: category.items.map(({ priceMinor, ...item }) => ({
      ...item,
      price: menuPriceInput(priceMinor, decimal),
    })),
  }));
}

export type DraftToMenu =
  | { ok: true; menu: MenuCategory[] }
  | { ok: false; badPrice: { categoryId: string; itemId: string } };

/** The draft as a menu to save, or the first dish whose price is not a price. */
export function draftToMenu(draft: MenuDraftCategory[]): DraftToMenu {
  const menu: MenuCategory[] = [];
  for (const category of draft) {
    const items: MenuItem[] = [];
    for (const { price, ...item } of category.items) {
      const priceMinor = parseMenuPrice(price);
      if (priceMinor === "invalid") {
        return { ok: false, badPrice: { categoryId: category.id, itemId: item.id } };
      }
      items.push({ ...item, priceMinor });
    }
    menu.push({ ...category, items });
  }
  return { ok: true, menu };
}

export function newMenuItem(id: string, name: MenuText = {}): MenuDraftItem {
  return {
    id,
    name,
    description: {},
    price: "",
    mediaAssetId: null,
    allergens: [],
    tags: [],
    available: true,
    visible: true,
    vatRate: null,
  };
}

export function newMenuCategory(
  id: string,
  name: MenuText = {},
  hours: { from: string; until: string } | null = null,
): MenuDraftCategory {
  return {
    id,
    name,
    note: {},
    servedFrom: hours?.from ?? null,
    servedUntil: hours?.until ?? null,
    visible: true,
    vatRate: null,
    items: [],
  };
}

/** A list with the entry at `index` moved by `step` (−1 up, +1 down); unchanged at the ends. */
export function moveInList<T>(list: T[], index: number, step: -1 | 1): T[] {
  const target = index + step;
  if (index < 0 || index >= list.length || target < 0 || target >= list.length) return list;
  const next = [...list];
  [next[index], next[target]] = [next[target]!, next[index]!];
  return next;
}
