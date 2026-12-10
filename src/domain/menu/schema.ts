import { z } from "zod";
import {
  MAX_MENU_CATEGORIES,
  MAX_MENU_ITEMS,
  MENU_ALLERGENS,
  MENU_DESCRIPTION_MAX,
  MENU_LOCALES,
  MENU_NAME_MAX,
  MENU_NOTE_MAX,
  MENU_PRICE_MAX_MINOR,
  MENU_TAGS,
  type MenuCategory,
} from "./types";

/*
 * The menu an owner saves, checked before it reaches the database (which
 * checks it again). The messages are keys under admin.pages.settings.menu.errors.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;

const text = (max: number) =>
  z
    .object(
      Object.fromEntries(MENU_LOCALES.map((l) => [l, z.string().trim().max(max).optional()])) as {
        [K in (typeof MENU_LOCALES)[number]]: z.ZodOptional<z.ZodString>;
      },
    )
    .strip()
    .transform((value) =>
      Object.fromEntries(Object.entries(value).filter(([, v]) => v && v.length > 0)),
    );

/** A VAT rate in percent, as the database keeps it (0–30, two decimals). */
const vatRate = z
  .number()
  .min(0)
  .max(30)
  .refine((v) => Math.abs(Math.round(v * 100) - v * 100) < 1e-6, "vatRate")
  .nullable();

const named = (value: Record<string, unknown>) => Object.keys(value).length > 0;

const itemSchema = z.object({
  id: z.string().regex(UUID),
  name: text(MENU_NAME_MAX).refine(named, "itemName"),
  description: text(MENU_DESCRIPTION_MAX),
  priceMinor: z.number().int().min(0).max(MENU_PRICE_MAX_MINOR).nullable(),
  mediaAssetId: z.string().regex(UUID).nullable(),
  allergens: z.array(z.enum(MENU_ALLERGENS)).max(MENU_ALLERGENS.length),
  tags: z.array(z.enum(MENU_TAGS)).max(MENU_TAGS.length),
  available: z.boolean(),
  visible: z.boolean(),
  vatRate,
});

const categorySchema = z
  .object({
    id: z.string().regex(UUID),
    name: text(MENU_NAME_MAX).refine(named, "categoryName"),
    note: text(MENU_NOTE_MAX),
    servedFrom: z.string().regex(CLOCK).nullable(),
    servedUntil: z.string().regex(CLOCK).nullable(),
    visible: z.boolean(),
    vatRate,
    items: z.array(itemSchema),
  })
  .refine((c) => (c.servedFrom == null) === (c.servedUntil == null), "hoursBoth")
  .refine((c) => c.servedFrom == null || c.servedFrom !== c.servedUntil, "hoursSame");

export const menuSchema = z
  .array(categorySchema)
  .max(MAX_MENU_CATEGORIES, "tooManyCategories")
  .refine((menu) => menu.reduce((n, c) => n + c.items.length, 0) <= MAX_MENU_ITEMS, "tooManyItems")
  .refine((menu) => {
    const ids = menu.flatMap((c) => [c.id, ...c.items.map((i) => i.id)]);
    return new Set(ids.map((id) => id.toLowerCase())).size === ids.length;
  }, "duplicateId");

export type MenuParse =
  { ok: true; menu: MenuCategory[] } | { ok: false; error: string; path: (string | number)[] };

/** The menu as sent by the editor, or the first problem with where it is. */
export function parseMenu(raw: unknown): MenuParse {
  const result = menuSchema.safeParse(raw);
  if (result.success) {
    return {
      ok: true,
      menu: result.data.map((c) => ({
        ...c,
        items: c.items.map((i) => ({
          ...i,
          allergens: [...new Set(i.allergens)],
          tags: [...new Set(i.tags)],
        })),
      })) as MenuCategory[],
    };
  }
  const issue = result.error.issues[0]!;
  const known = new Set([
    "itemName",
    "categoryName",
    "hoursBoth",
    "hoursSame",
    "tooManyCategories",
    "tooManyItems",
    "duplicateId",
    "vatRate",
  ]);
  return {
    ok: false,
    error: known.has(issue.message) ? issue.message : "invalid",
    path: issue.path.map((p) => (typeof p === "symbol" ? String(p) : p)),
  };
}
