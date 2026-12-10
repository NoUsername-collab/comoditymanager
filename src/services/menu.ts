import { cache } from "react";
import { unstable_cache } from "next/cache";
import { CACHE_TAGS, tenantTag } from "@/lib/cache-tags";
import { createPublicAdminClient } from "@/lib/supabase/admin";
import { getTenantScope } from "@/lib/tenant/scope";
import { getCountryFiscalProfile } from "@/domain/fiscal/country-fiscal-profile";
import { menuFromRows, type MenuCategory } from "@/domain/menu/types";

/*
 * The property's menu (migration 131): read for the guest app (cached per
 * property) and for the editor (fresh), saved whole by save_guest_menu.
 */

const CATEGORY_COLUMNS =
  "id, name, note, served_from, served_until, visible, sort_order, vat_rate";
const ITEM_COLUMNS =
  "id, category_id, name, description, price_minor, media_asset_id, allergens, tags, available, visible, sort_order, vat_rate";

async function readMenu(tenantId: string): Promise<MenuCategory[]> {
  const supabase = createPublicAdminClient();
  const [categories, items] = await Promise.all([
    supabase.from("menu_categories").select(CATEGORY_COLUMNS).eq("tenant_id", tenantId),
    supabase.from("menu_items").select(ITEM_COLUMNS).eq("tenant_id", tenantId),
  ]);
  if (categories.error) throw new Error(categories.error.message);
  if (items.error) throw new Error(items.error.message);
  return menuFromRows(
    (categories.data ?? []) as Record<string, unknown>[],
    (items.data ?? []) as Record<string, unknown>[],
  );
}

/** The currency the property bills in, which its menu prices are in. */
async function readCurrency(tenantId: string): Promise<string> {
  const { data } = await createPublicAdminClient()
    .from("tenants")
    .select("country")
    .eq("id", tenantId)
    .maybeSingle();
  return getCountryFiscalProfile(data?.country as string | null | undefined).currency;
}

export type PropertyMenu = { menu: MenuCategory[]; currency: string };

const cachedMenu = (tenantId: string) =>
  unstable_cache(
    async (): Promise<PropertyMenu> => {
      const [menu, currency] = await Promise.all([readMenu(tenantId), readCurrency(tenantId)]);
      return { menu, currency };
    },
    ["menu", tenantId],
    { tags: [CACHE_TAGS.menu, tenantTag(tenantId, CACHE_TAGS.menu)], revalidate: 300 },
  );

/** The menu as guests read it (every category and dish; the guest app picks what shows). */
export const getMenuForTenant = cache((tenantId: string) => cachedMenu(tenantId)());

/** The currency the property bills in, for the guest app's bill and orders. */
export const getPropertyCurrency = cache((tenantId: string) => readCurrency(tenantId));

/** The menu as staff edit it, read fresh. */
export async function getMenuForEditing(): Promise<PropertyMenu> {
  const { tenantId } = await getTenantScope();
  const [menu, currency] = await Promise.all([readMenu(tenantId), readCurrency(tenantId)]);
  return { menu, currency };
}

export type SaveMenuResult =
  { ok: true; tenantId: string } | { ok: false; reason: "photo" | "failed" };

/** Saves the whole menu at once: the order given is the order shown, what is left out goes. */
export async function saveMenu(menu: MenuCategory[]): Promise<SaveMenuResult> {
  const { tenantId, supabase } = await getTenantScope();
  const { error } = await supabase.rpc("save_guest_menu", {
    p_tenant_id: tenantId,
    p_categories: menu,
  });
  if (!error) return { ok: true, tenantId };
  return { ok: false, reason: error.message.includes("menu.foreign_photo") ? "photo" : "failed" };
}
