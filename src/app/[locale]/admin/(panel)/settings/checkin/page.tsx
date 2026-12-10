import { getTranslations } from "next-intl/server";
import { CheckinSettingsPanel } from "@/features/checkin/ui/CheckinSettingsPanel";
import { OperationalHoursForm } from "@/features/settings/ui/OperationalHoursForm";
import { SettingsPageLayout } from "@/components/admin/settings/SettingsPageLayout";
import { SettingsSection } from "@/components/admin/settings/SettingsSection";
import { loadCheckinSettingsPage } from "@/features/checkin/loaders";
import { resolveTenantCountryForRequest } from "@/lib/tenant/resolve-fiscal-tenant";
import {
  buildSettingsAlerts,
  guardSettingsPermission,
  pensionSettingsErrorMessage,
} from "@/lib/settings/page-context";

export const dynamic = "force-dynamic";

export default async function SettingsCheckinPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const [t, params, ctx, checkinSettings, country] = await Promise.all([
    getTranslations("admin.pages.settings"),
    searchParams,
    guardSettingsPermission("pension_settings"),
    loadCheckinSettingsPage(),
    resolveTenantCountryForRequest(),
  ]);

  const alerts = await buildSettingsAlerts(params);
  const error = pensionSettingsErrorMessage(ctx.pensionResult.error, t);
  if (error) alerts.push({ tone: "error", message: error });
  const settings = ctx.pensionResult.settings;

  return (
    <SettingsPageLayout alerts={alerts} title={t("navCheckin")} description={t("navCheckinDesc")}>
      {settings ? (
        <SettingsSection title={t("stayHours.title")}>
          <OperationalHoursForm settings={settings} />
        </SettingsSection>
      ) : null}
      <SettingsSection title={t("checkin.title")}>
        <CheckinSettingsPanel settings={checkinSettings} country={country} />
      </SettingsSection>
    </SettingsPageLayout>
  );
}
