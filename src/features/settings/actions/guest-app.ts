"use server";

import { isRedirectError } from "next/dist/client/components/redirect-error";
import { revalidatePath, updateTag } from "next/cache";
import { localeRedirect as redirect } from "@/i18n/server-redirect";
import { parseGuestAppSettingsInput } from "@/domain/settings/schemas/guest-app";
import { upsertGuestAppSettingsImpl } from "@/services/guest-app/mutations";
import { requireStaffPermission } from "@/lib/auth/require-staff";
import { resolveRequestTenant } from "@/lib/tenant/active";
import { logAdminActivityFromSession } from "@/services/activity-log";
import { getTranslations } from "next-intl/server";
import { settingsActionErrorMessage } from "@/lib/settings/action-error";

export async function saveGuestAppSettingsAction(
  input: unknown,
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const [t] = await Promise.all([
      getTranslations("admin.serverActions"),
      requireStaffPermission("pension_settings"),
    ]);

    const tenant = await resolveRequestTenant();
    if (!tenant) {
      return { ok: false, error: t("tenantNotResolved") };
    }

    const parsed = parseGuestAppSettingsInput(input);
    if (!parsed.ok) {
      // A web address is the one field owners get wrong in ways we cannot fix for them.
      return {
        ok: false,
        error: parsed.error.includes("invalid_url") ? t("invalidUrl") : parsed.error,
      };
    }

    await upsertGuestAppSettingsImpl(tenant.id, parsed.data);
    // Guests read the settings through a cache; without this they would see the change only minutes later.
    updateTag(`tenant-${tenant.id}-guest-app-settings`);

    revalidatePath("/admin/settings/guest-app");
    revalidatePath("/stay", "layout");

    await logAdminActivityFromSession({
      action: "settings.guest_app_updated",
      entityType: "settings",
      summary: "Guest app settings updated",
      metadata: { enabled: parsed.data.enabled },
    });

    await redirect("/admin/settings/guest-app?saved=1");
    return { ok: true };
  } catch (error) {
    if (isRedirectError(error)) throw error;
    const t = await getTranslations("admin.serverActions");
    return { ok: false, error: settingsActionErrorMessage(error, t) };
  }
}
