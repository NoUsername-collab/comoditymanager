import { getTranslations } from "next-intl/server";
import { SettingsPageLayout } from "@/components/admin/settings/SettingsPageLayout";
import { SettingsSection } from "@/components/admin/settings/SettingsSection";
import { loadRestaurantPage } from "@/features/settings/loaders";
import { MenuEditor } from "@/features/settings/ui/menu/MenuEditor";
import { RestaurantOrdersSettings } from "@/features/settings/ui/RestaurantOrdersSettings";
import { guardSettingsPermission } from "@/lib/settings/page-context";
import "@/styles/features/admin/admin-menu-editor.css";

export const dynamic = "force-dynamic";

/** The restaurant in one place: what is served and when (the menu), and ordering from it. */
export default async function SettingsRestaurantPage() {
  const [t, , data] = await Promise.all([
    getTranslations("admin.pages.settings"),
    guardSettingsPermission("pension_settings"),
    loadRestaurantPage(),
  ]);

  return (
    <SettingsPageLayout title={t("navRestaurant")} description={t("navRestaurantDesc")}>
      <SettingsSection
        title={t("restaurant.ordersTitle")}
        description={t("restaurant.ordersSectionDesc")}
      >
        <RestaurantOrdersSettings
          ordersEnabled={data.orders.enabled}
          orderEmailsOn={data.orders.emailsOn}
          guestAppEnabled={data.orders.guestAppEnabled}
          menuHasDishes={data.orders.menuHasDishes}
        />
      </SettingsSection>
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
