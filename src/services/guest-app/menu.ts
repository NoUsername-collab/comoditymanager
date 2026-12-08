import { requireTenantIdForData } from "@/lib/tenant/guards";
import { guestMenuView, type GuestMenuSection } from "@/domain/menu/guest-view";
import type { MenuLocale } from "@/domain/menu/types";
import { listMediaForTenant } from "@/services/media-library";
import { getMenuForTenant } from "@/services/menu";

/** The property's menu as its guests read it, in their language (both reads are cached). */
export async function loadGuestMenu(
  locale: string,
  primaryLocale: MenuLocale,
): Promise<GuestMenuSection[]> {
  const tenantId = await requireTenantIdForData();
  const [{ menu, currency }, photos] = await Promise.all([
    getMenuForTenant(tenantId),
    listMediaForTenant(tenantId),
  ]);
  return guestMenuView(menu, photos, { locale, primaryLocale, currency });
}
