import { getTranslations } from "next-intl/server";
import { SettingsPageLayout } from "@/components/admin/settings/SettingsPageLayout";
import { SettingsSection } from "@/components/admin/settings/SettingsSection";
import { loadMenuPage } from "@/features/settings/loaders";
import { MenuEditor } from "@/features/settings/ui/menu/MenuEditor";
import { guardSettingsPermission } from "@/lib/settings/page-context";
import "@/styles/features/admin/admin-menu-editor.css";

export const dynamic = "force-dynamic";

export default async function SettingsMenuPage() {
  const [t, , data] = await Promise.all([
    getTranslations("admin.pages.settings"),
    guardSettingsPermission("pension_settings"),
    loadMenuPage(),
  ]);

  return (
    <SettingsPageLayout title={t("navMenu")} description={t("navMenuDesc")}>
      <SettingsSection title={t("menu.sectionTitle")} description={t("menu.sectionDesc")}>
        <MenuEditor
          initial={data.menu}
          currency={data.currency}
          vat={data.vat}
          photos={data.photos}
          primaryLocale={data.primaryLocale}
          locales={data.locales}
        />
      </SettingsSection>
    </SettingsPageLayout>
  );
}
