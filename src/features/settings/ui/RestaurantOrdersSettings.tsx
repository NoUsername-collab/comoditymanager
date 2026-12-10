"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { SettingRow } from "@/components/admin/settings/SettingRow";
import { setMenuOrdersEnabledAction } from "@/features/settings/actions/restaurant";

/**
 * Settings → Restaurant, the part about orders: the one switch for guest ordering, and where the
 * rest lives (the email, the guest app that shows the menu, the page where staff handle orders).
 */
export function RestaurantOrdersSettings({
  ordersEnabled,
  orderEmailsOn,
  guestAppEnabled,
  menuHasDishes,
  readOnly = false,
}: {
  ordersEnabled: boolean;
  orderEmailsOn: boolean;
  guestAppEnabled: boolean;
  menuHasDishes: boolean;
  readOnly?: boolean;
}) {
  const t = useTranslations("admin.pages.settings.restaurant");
  const [enabled, setEnabled] = useState(ordersEnabled);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();

  function change(next: boolean) {
    const before = enabled;
    setEnabled(next);
    setError(null);
    setSaved(false);
    startTransition(async () => {
      const result = await setMenuOrdersEnabledAction(next);
      if (result.ok) {
        setSaved(true);
      } else {
        setEnabled(before);
        setError(result.error);
      }
    });
  }

  return (
    <div className="admin-settings-fields">
      <SettingRow label={t("ordersLabel")} description={t("ordersDesc")}>
        <label className="checkin-toggle">
          <input
            type="checkbox"
            checked={enabled}
            disabled={readOnly || pending}
            onChange={(e) => change(e.target.checked)}
            aria-label={t("ordersLabel")}
          />
          <span className="checkin-toggle__slider" />
        </label>
      </SettingRow>
      <p
        className="admin-settings-hint"
        role="status"
        aria-live="polite"
        hidden={!pending && !saved}
      >
        {pending ? t("saving") : saved ? t("saved") : null}
      </p>
      {error ? (
        <p className="settings-alerts__item settings-alerts__item--error" role="alert">
          {error}
        </p>
      ) : null}
      {enabled && !guestAppEnabled ? (
        <p className="admin-settings-hint">
          {t("guestAppOff")} <Link href="/admin/settings/guest-app">{t("guestAppLink")}</Link>
        </p>
      ) : null}
      {enabled && !menuHasDishes ? <p className="admin-settings-hint">{t("menuEmpty")}</p> : null}
      <p className="admin-settings-hint">
        {orderEmailsOn ? t("emailOn") : t("emailOff")}{" "}
        <Link href="/admin/settings/email">{t("emailLink")}</Link>
      </p>
      <p className="admin-settings-hint">
        {t("handleOrders")} <Link href="/admin/cereri">{t("handleOrdersLink")}</Link>
      </p>
    </div>
  );
}
