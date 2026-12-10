import { mediaFocus, type MediaAsset } from "@/domain/media/types";
import {
  formatMenuPrice,
  guestMenu,
  menuHours,
  pickMenuText,
  type MenuAllergen,
  type MenuCategory,
  type MenuLocale,
  type MenuTag,
} from "./types";

/** A dish as a guest reads it: in their language, priced, with its photo. */
export type GuestMenuDish = {
  id: string;
  name: string;
  description: string;
  /** Formatted in the property's currency; null = included or on request. */
  price: string | null;
  /** The price in minor units, for an order's running total; null = not priced. */
  priceMinor: number | null;
  /** A guest can put it in an order: priced and available today. */
  orderable: boolean;
  photo: { url: string; position: string } | null;
  allergens: MenuAllergen[];
  tags: MenuTag[];
  available: boolean;
};

export type GuestMenuSection = {
  id: string;
  name: string;
  note: string;
  /** "08:00–10:30", or "" when served at any time. */
  hours: string;
  dishes: GuestMenuDish[];
};

/**
 * The menu for the guest app: only what is shown and named, each text in the
 * guest's language or else the site's main one, photos from the library (a
 * photo deleted since is simply left out).
 */
export function guestMenuView(
  menu: MenuCategory[],
  photos: MediaAsset[],
  options: { locale: string; primaryLocale: MenuLocale; currency: string },
): GuestMenuSection[] {
  const { locale, primaryLocale, currency } = options;
  const byId = new Map(photos.map((p) => [p.id, p]));
  const text = (value: Parameters<typeof pickMenuText>[0]) =>
    pickMenuText(value, locale, primaryLocale);

  return guestMenu(menu).map((category) => ({
    id: category.id,
    name: text(category.name),
    note: text(category.note),
    hours: menuHours(category),
    dishes: category.items.map((item) => {
      const photo = item.mediaAssetId ? byId.get(item.mediaAssetId) : undefined;
      return {
        id: item.id,
        name: text(item.name),
        description: text(item.description),
        price: item.priceMinor == null ? null : formatMenuPrice(item.priceMinor, currency, locale),
        priceMinor: item.priceMinor,
        orderable: item.priceMinor != null && item.available,
        photo: photo ? { url: photo.url, position: mediaFocus(photo) } : null,
        allergens: item.allergens,
        tags: item.tags,
        available: item.available,
      };
    }),
  }));
}
