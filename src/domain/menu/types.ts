/*
 * The property's menu (migration 131): categories, each served at its hours,
 * with their dishes. Texts per language; prices in minor units of the
 * property's currency, none meaning included or on request.
 */

export const MENU_LOCALES = ["ro", "en", "bg"] as const;
export type MenuLocale = (typeof MENU_LOCALES)[number];
export type MenuText = Partial<Record<MenuLocale, string>>;

/** The 14 allergens EU Regulation 1169/2011 asks food businesses to name, in its order. */
export const MENU_ALLERGENS = [
  "gluten",
  "crustaceans",
  "eggs",
  "fish",
  "peanuts",
  "soy",
  "milk",
  "nuts",
  "celery",
  "mustard",
  "sesame",
  "sulphites",
  "lupin",
  "molluscs",
] as const;
export type MenuAllergen = (typeof MENU_ALLERGENS)[number];

export const MENU_TAGS = ["vegetarian", "vegan", "gluten_free", "spicy", "local", "house"] as const;
export type MenuTag = (typeof MENU_TAGS)[number];

export const MAX_MENU_CATEGORIES = 30;
export const MAX_MENU_ITEMS = 400;
export const MENU_NAME_MAX = 120;
export const MENU_DESCRIPTION_MAX = 600;
export const MENU_NOTE_MAX = 300;
/** 1,000,000.00 in any currency the app bills in. */
export const MENU_PRICE_MAX_MINOR = 100_000_000;

export type MenuItem = {
  id: string;
  name: MenuText;
  description: MenuText;
  /** Minor units (bani, cents); null = included or on request. */
  priceMinor: number | null;
  /** A photo from the property's library. */
  mediaAssetId: string | null;
  allergens: MenuAllergen[];
  tags: MenuTag[];
  /** False = not available today, still on the menu. */
  available: boolean;
  visible: boolean;
  /** VAT rate when it differs from its category's (a wine among juices); null = the category's. */
  vatRate: number | null;
};

export type MenuCategory = {
  id: string;
  name: MenuText;
  note: MenuText;
  /** "HH:MM", both or neither. */
  servedFrom: string | null;
  servedUntil: string | null;
  visible: boolean;
  /** VAT rate of its dishes; null = the country's rate for food. */
  vatRate: number | null;
  items: MenuItem[];
};

function menuText(raw: unknown): MenuText {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: MenuText = {};
  for (const locale of MENU_LOCALES) {
    const value = (raw as Record<string, unknown>)[locale];
    if (typeof value === "string" && value.trim()) out[locale] = value.trim();
  }
  return out;
}

/** "08:00:00" from the database as "08:00". */
function clock(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const match = /^(\d{2}):(\d{2})/.exec(raw);
  return match ? `${match[1]}:${match[2]}` : null;
}

function rate(raw: unknown): number | null {
  if (raw == null || raw === "") return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

function known<T extends string>(list: readonly T[], raw: unknown): T[] {
  if (!Array.isArray(raw)) return [];
  return list.filter((value) => raw.includes(value));
}

/** The menu from its rows, in their order; a dish without its category is left out. */
export function menuFromRows(
  categoryRows: Record<string, unknown>[],
  itemRows: Record<string, unknown>[],
): MenuCategory[] {
  const bySort = (a: Record<string, unknown>, b: Record<string, unknown>) =>
    Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0);
  const categories = [...categoryRows].sort(bySort).map((row): MenuCategory => ({
    id: String(row.id),
    name: menuText(row.name),
    note: menuText(row.note),
    servedFrom: clock(row.served_from),
    servedUntil: clock(row.served_until),
    visible: row.visible !== false,
    vatRate: rate(row.vat_rate),
    items: [],
  }));
  const byId = new Map(categories.map((c) => [c.id, c]));
  for (const row of [...itemRows].sort(bySort)) {
    const category = byId.get(String(row.category_id));
    if (!category) continue;
    const price = row.price_minor;
    category.items.push({
      id: String(row.id),
      name: menuText(row.name),
      description: menuText(row.description),
      priceMinor: typeof price === "number" && Number.isFinite(price) ? price : null,
      mediaAssetId: typeof row.media_asset_id === "string" ? row.media_asset_id : null,
      allergens: known(MENU_ALLERGENS, row.allergens),
      tags: known(MENU_TAGS, row.tags),
      available: row.available !== false,
      visible: row.visible !== false,
      vatRate: rate(row.vat_rate),
    });
  }
  return categories;
}

/**
 * A text in the guest's language, else in the site's main one, else in any:
 * an owner writes in one language and the menu still reads everywhere.
 */
export function pickMenuText(text: MenuText, locale: string, primary: MenuLocale = "ro"): string {
  const own = MENU_LOCALES.find((l) => l === locale);
  for (const candidate of [own, primary, ...MENU_LOCALES]) {
    const value = candidate ? text[candidate]?.trim() : undefined;
    if (value) return value;
  }
  return "";
}

function hasText(text: MenuText): boolean {
  return MENU_LOCALES.some((l) => Boolean(text[l]?.trim()));
}

/**
 * What a guest sees: shown categories with at least one shown, named dish.
 * Dishes not available today stay, marked, so a guest knows they exist.
 */
export function guestMenu(menu: MenuCategory[]): MenuCategory[] {
  return menu
    .filter((category) => category.visible && hasText(category.name))
    .map((category) => ({
      ...category,
      items: category.items.filter((item) => item.visible && hasText(item.name)),
    }))
    .filter((category) => category.items.length > 0);
}

/**
 * A price as typed by an owner ("12", "12,5", "12.50", "1 250,00") in minor
 * units; "" is no price; null when it is not a price.
 */
export function parseMenuPrice(raw: string): number | null | "invalid" {
  const text = raw.replace(/[\s ]/g, "");
  if (text === "") return null;
  const match = /^(\d{1,7})(?:[.,](\d{1,2}))?$/.exec(text);
  if (!match) return "invalid";
  const minor = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return minor <= MENU_PRICE_MAX_MINOR ? minor : "invalid";
}

/** A price as an owner edits it: "12,50" (Romanian) or "12.50". */
export function menuPriceInput(minor: number | null, decimal: "," | "." = ","): string {
  if (minor == null) return "";
  const whole = Math.floor(minor / 100);
  const cents = minor % 100;
  return cents === 0 ? String(whole) : `${whole}${decimal}${String(cents).padStart(2, "0")}`;
}

export function formatMenuPrice(minor: number, currency: string, locale: string): string {
  const tag = locale === "bg" ? "bg-BG" : locale === "en" ? "en-GB" : "ro-RO";
  return new Intl.NumberFormat(tag, {
    style: "currency",
    currency,
    minimumFractionDigits: minor % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(minor / 100);
}

/** "08:00–10:30", for a category served at set hours. */
export function menuHours(category: Pick<MenuCategory, "servedFrom" | "servedUntil">): string {
  return category.servedFrom && category.servedUntil
    ? `${category.servedFrom}–${category.servedUntil}`
    : "";
}
