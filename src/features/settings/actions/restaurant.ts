"use server";

import { revalidatePath, updateTag } from "next/cache";
import { getTranslations } from "next-intl/server";
import { requireStaffPermission } from "@/lib/auth/require-staff";
import { resolveRequestTenant } from "@/lib/tenant/active";
import { setGuestMenuOrdersEnabledImpl } from "@/services/guest-app/mutations";
import { logAdminActivityFromSession } from "@/services/activity-log";
import { settingsActionErrorMessage } from "@/lib/settings/action-error";

/** Settings → Restaurant: turns guest ordering from the menu on or off. */
export async function setMenuOrdersEnabledAction(
  enabled: boolean,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const t = await getTranslations("admin.serverActions");
  try {
    await requireStaffPermission("pension_settings");
    const tenant = await resolveRequestTenant();
    if (!tenant) return { ok: false, error: t("tenantNotResolved") };

    await setGuestMenuOrdersEnabledImpl(tenant.id, enabled === true);
    // Guests read the settings through a cache; without this they would see the change only minutes later.
    updateTag(`tenant-${tenant.id}-guest-app-settings`);
    revalidatePath("/admin/settings/restaurant");
    revalidatePath("/admin/settings/guest-app");
    revalidatePath("/stay", "layout");

    await logAdminActivityFromSession({
      action: "settings.menu_orders_updated",
      entityType: "settings",
      summary: enabled ? "Menu ordering turned on" : "Menu ordering turned off",
      metadata: { enabled },
    });
    return { ok: true };
  } catch (error) {
    return { ok: false, error: settingsActionErrorMessage(error, t) };
  }
}
