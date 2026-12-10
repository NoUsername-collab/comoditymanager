"use client";

import type { GuestSiteBrand } from "@/features/guest-app/themes/loader";
import type { ReactNode } from "react";
import { useMemo, useRef, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { DESIGN_THEME_IDS } from "@/design/themes/catalog";
import type {
  GuestAppFeatureId,
  GuestAppFeatureState,
  GuestAppSettings,
} from "@/domain/guest-app/types";
import type { GuestAppThemeSource } from "@/design/themes/types";
import { guestAppFeatureLabel } from "@/features/guest-app/feature-labels";
import { saveGuestAppSettingsAction } from "@/features/settings/actions/guest-app";
import { AdminSubmitButton } from "@/components/admin/feedback/AdminSubmitButton";
import { SettingsAlerts, type SettingsAlert } from "@/components/admin/settings/SettingsAlerts";
import { SettingsSection } from "@/components/admin/settings/SettingsSection";
import { SettingsFieldHint } from "@/components/admin/settings/SettingsFieldHint";
import { GuestAppSettingsPreview } from "@/features/settings/ui/GuestAppSettingsPreview";
import { GuestAppStudio } from "@/features/settings/ui/GuestAppStudio";
import { IdentityContactSummary } from "@/features/settings/ui/IdentityContactSummary";
import type { PensionContact } from "@/domain/settings/pension-identity";
import {
  buildGuestAppStudioDraft,
  studioDraftToGuestAppSettings,
  type GuestAppStudioDraft,
} from "@/features/settings/ui/guest-app-preview-model";
import { useSettingsUnsavedWarning } from "@/hooks/useSettingsUnsavedWarning";
import {
  GUEST_QUICK_REQUEST_KINDS,
  GUEST_REQUEST_ICONS,
} from "@/domain/guest-app/reception-request";

function FormSection({
  title,
  description,
  children,
  defaultOpen = true,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  defaultOpen?: boolean;
}) {
  return (
    <SettingsSection title={title} description={description} defaultOpen={defaultOpen}>
      {children}
    </SettingsSection>
  );
}

export function GuestAppSettingsForm({
  settings,
  displayName,
  publicThemeId,
  siteBrand,
  logoUrl,
  primaryContact,
  primaryAddress,
  readOnly = false,
  alerts = [],
}: {
  settings: GuestAppSettings;
  displayName: string;
  publicThemeId: string;
  /** The site's own colour and heading font. */
  siteBrand?: GuestSiteBrand | null;
  logoUrl: string;
  /** Contact and address from Property identity, shown unless overridden here. */
  primaryContact: PensionContact;
  primaryAddress: string | null;
  readOnly?: boolean;
  alerts?: SettingsAlert[];
}) {
  const t = useTranslations("admin.pages.guestApp");
  const tCommon = useTranslations("admin.common");
  const tThemes = useTranslations("admin.pages.publicSite.themes");
  const tSettings = useTranslations("admin.pages.settings");
  const tRequests = useTranslations("admin.pages.guestRequests");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const [draft, setDraft] = useState<GuestAppStudioDraft>(() => buildGuestAppStudioDraft(settings));
  const previewSettings = useMemo(() => {
    const next = studioDraftToGuestAppSettings(draft);
    return {
      ...next,
      appearance: {
        ...next.appearance,
        logoUrl: logoUrl.trim() || null,
      },
    };
  }, [draft, logoUrl]);
  const initialSnapshot = useRef(JSON.stringify(studioDraftToGuestAppSettings(draft)));
  const dirty = JSON.stringify(studioDraftToGuestAppSettings(draft)) !== initialSnapshot.current;
  useSettingsUnsavedWarning(dirty && !pending && !readOnly);

  // The app shows a contact written for it alone before the one in Property identity.
  const hasOwnContact = Boolean(
    draft.hotelPhone.trim() || draft.hotelEmail.trim() || draft.address.trim(),
  );
  // Opened once, when the page loads with such a contact, so clearing a field does not shut it.
  const [ownContactOnLoad] = useState(hasOwnContact);

  function patchDraft(partial: Partial<GuestAppStudioDraft>) {
    setDraft((d) => ({ ...d, ...partial }));
  }

  function setFeatureState(id: GuestAppFeatureId, state: GuestAppFeatureState) {
    setDraft((d) => ({
      ...d,
      features: d.features.map((f) => (f.id === id ? { ...f, state } : f)),
    }));
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await saveGuestAppSettingsAction(studioDraftToGuestAppSettings(draft));
      if (!result.ok) setError(result.error);
    });
  }

  return (
    <GuestAppStudio
      enabled={draft.enabled}
      dirty={dirty}
      preview={
        <GuestAppSettingsPreview
          settings={previewSettings}
          displayName={displayName}
          publicThemeId={publicThemeId}
          siteBrand={siteBrand}
        />
      }
      saveControl={
        readOnly ? null : (
          <AdminSubmitButton
            form="guest-app-studio-form"
            type="submit"
            variant="primary"
            size="sm"
            disabled={pending}
          >
            {pending ? tCommon("saving") : t("save")}
          </AdminSubmitButton>
        )
      }
      banner={
        <>
          <SettingsAlerts alerts={alerts} />
          {!readOnly && dirty ? (
            <p className="settings-unsaved-banner pub-site-studio__unsaved" role="status">
              {tSettings("unsavedChanges")}
            </p>
          ) : null}
          {error ? (
            <div className="settings-alerts">
              <p className="settings-alerts__item settings-alerts__item--error" role="alert">
                {error}
              </p>
            </div>
          ) : null}
        </>
      }
      form={
        <form id="guest-app-studio-form" onSubmit={handleSubmit} className="settings-form-stack">
          <fieldset disabled={readOnly} className="settings-form-stack border-0 p-0 m-0 min-w-0">
            {error ? (
              <div className="settings-alerts">
                <p className="settings-alerts__item settings-alerts__item--error" role="alert">
                  {error}
                </p>
              </div>
            ) : null}

            <FormSection title={t("general")}>
              <div className="admin-settings-fields">
                <label className="pub-settings-section-toggle">
                  <input
                    type="checkbox"
                    checked={draft.enabled}
                    onChange={(e) => patchDraft({ enabled: e.target.checked })}
                  />
                  <span>{t("enabled")}</span>
                </label>
              </div>
            </FormSection>

            <FormSection title={t("hotelContent")}>
              <div className="admin-settings-fields admin-settings-fields--2col">
                <div className="admin-settings-fields__full">
                  <IdentityContactSummary
                    contact={{
                      phone:
                        draft.hotelPhone.trim() ||
                        (draft.usePrimaryContact ? primaryContact.phone : null),
                      email:
                        draft.hotelEmail.trim() ||
                        (draft.usePrimaryContact ? primaryContact.email : null),
                      whatsapp: draft.usePrimaryContact ? primaryContact.whatsapp : null,
                    }}
                    address={
                      draft.address.trim() || (draft.usePrimaryContact ? primaryAddress : null)
                    }
                    lead={
                      hasOwnContact
                        ? t("contactOwn")
                        : draft.usePrimaryContact
                          ? t("contactFromIdentity")
                          : t("contactNone")
                    }
                  />
                </div>
                <label className="admin-settings-fields__full">
                  <span>{t("shortDescription")}</span>
                  <textarea
                    rows={2}
                    value={draft.shortDescription}
                    onChange={(e) => patchDraft({ shortDescription: e.target.value })}
                  />
                </label>
                <label className="admin-settings-fields__full">
                  <span>{t("longDescription")}</span>
                  <textarea
                    rows={4}
                    value={draft.longDescription}
                    onChange={(e) => patchDraft({ longDescription: e.target.value })}
                  />
                </label>
                <label className="admin-settings-fields__full">
                  <span>{t("website")}</span>
                  <input
                    value={draft.website}
                    onChange={(e) => patchDraft({ website: e.target.value })}
                  />
                </label>
                <details
                  className="admin-settings-fields__full identity-contact-override"
                  open={ownContactOnLoad || undefined}
                >
                  <summary>{t("contactOverrideTitle")}</summary>
                  <div className="admin-settings-fields admin-settings-fields--2col">
                    <label className="pub-settings-section-toggle admin-settings-fields__full">
                      <input
                        type="checkbox"
                        checked={draft.usePrimaryContact}
                        onChange={(e) => patchDraft({ usePrimaryContact: e.target.checked })}
                      />
                      <span>{t("usePrimaryContact")}</span>
                    </label>
                    <label className="admin-settings-fields__full">
                      <span>{t("address")}</span>
                      <input
                        value={draft.address}
                        onChange={(e) => patchDraft({ address: e.target.value })}
                      />
                    </label>
                    <label>
                      <span>{t("phone")}</span>
                      <input
                        value={draft.hotelPhone}
                        onChange={(e) => patchDraft({ hotelPhone: e.target.value })}
                      />
                    </label>
                    <label>
                      <span>{t("email")}</span>
                      <input
                        type="email"
                        value={draft.hotelEmail}
                        onChange={(e) => patchDraft({ hotelEmail: e.target.value })}
                      />
                    </label>
                  </div>
                </details>
              </div>
            </FormSection>

            <FormSection title="Wi-Fi">
              <div className="admin-settings-fields">
                <label>
                  <span>{t("wifiNetwork")}</span>
                  <input
                    value={draft.wifiName}
                    onChange={(e) => patchDraft({ wifiName: e.target.value })}
                  />
                </label>
                <label>
                  <span>{t("wifiPassword")}</span>
                  <input
                    value={draft.wifiPassword}
                    onChange={(e) => patchDraft({ wifiPassword: e.target.value })}
                  />
                </label>
                <label>
                  <span>{t("wifiInstructions")}</span>
                  <textarea
                    rows={2}
                    value={draft.wifiInstructions}
                    onChange={(e) => patchDraft({ wifiInstructions: e.target.value })}
                  />
                </label>
              </div>
            </FormSection>

            <FormSection title={t("travelTips")}>
              <div className="admin-settings-fields">
                <label>
                  <span>{t("travelTipsHint")}</span>
                  <textarea
                    rows={4}
                    value={draft.travelTips}
                    onChange={(e) => patchDraft({ travelTips: e.target.value })}
                  />
                </label>
              </div>
            </FormSection>

            <FormSection
              title={t("facilities")}
              description={t("listItemsHint")}
              defaultOpen={false}
            >
              <div className="admin-settings-fields">
                <label>
                  <span>{t("facilitiesList")}</span>
                  <textarea
                    rows={4}
                    value={draft.facilitiesText}
                    onChange={(e) => patchDraft({ facilitiesText: e.target.value })}
                  />
                </label>
              </div>
            </FormSection>

            <FormSection title={t("services")} description={t("listItemsHint")} defaultOpen={false}>
              <div className="admin-settings-fields">
                <label>
                  <span>{t("servicesList")}</span>
                  <textarea
                    rows={4}
                    value={draft.servicesText}
                    onChange={(e) => patchDraft({ servicesText: e.target.value })}
                  />
                </label>
              </div>
            </FormSection>

            <FormSection
              title={t("quickRequests")}
              description={t("quickRequestsHint")}
              defaultOpen={false}
            >
              <div className="admin-settings-fields">
                {GUEST_QUICK_REQUEST_KINDS.map((kind) => (
                  <label key={kind} className="pub-settings-section-toggle">
                    <input
                      type="checkbox"
                      checked={draft.requestKinds.includes(kind)}
                      onChange={(e) =>
                        patchDraft({
                          requestKinds: e.target.checked
                            ? [...draft.requestKinds, kind]
                            : draft.requestKinds.filter((k) => k !== kind),
                        })
                      }
                    />
                    <span>{`${GUEST_REQUEST_ICONS[kind]} ${tRequests(`kind.${kind}`)}`}</span>
                  </label>
                ))}
              </div>
            </FormSection>

            <FormSection title={t("orders")} description={t("ordersHint")} defaultOpen={false}>
              <div className="admin-settings-fields">
                <label className="pub-settings-section-toggle">
                  <input
                    type="checkbox"
                    checked={draft.ordersEnabled}
                    onChange={(e) => patchDraft({ ordersEnabled: e.target.checked })}
                  />
                  <span>{t("ordersEnabled")}</span>
                </label>
              </div>
            </FormSection>

            <FormSection title={t("greenStay")} defaultOpen={false}>
              <div className="admin-settings-fields">
                <label className="pub-settings-section-toggle">
                  <input
                    type="checkbox"
                    checked={draft.greenEnabled}
                    onChange={(e) => patchDraft({ greenEnabled: e.target.checked })}
                  />
                  <span>{t("greenStayEnabled")}</span>
                </label>
                <label>
                  <span>{t("greenStayDescription")}</span>
                  <textarea
                    rows={3}
                    value={draft.greenDescription}
                    onChange={(e) => patchDraft({ greenDescription: e.target.value })}
                  />
                </label>
              </div>
            </FormSection>

            <FormSection title={t("loyalty")} description={t("loyaltyHint")} defaultOpen={false}>
              <div className="admin-settings-fields">
                <label className="pub-settings-section-toggle">
                  <input
                    type="checkbox"
                    checked={draft.loyaltyEnabled}
                    onChange={(e) => patchDraft({ loyaltyEnabled: e.target.checked })}
                  />
                  <span>{t("loyaltyEnabled")}</span>
                </label>
                <label>
                  <span>{t("nightsForPerk")}</span>
                  <input
                    type="number"
                    min={0}
                    max={365}
                    value={draft.nightsForPerk}
                    onChange={(e) =>
                      patchDraft({
                        nightsForPerk: Math.max(0, Math.min(365, Number(e.target.value) || 0)),
                      })
                    }
                  />
                </label>
                <SettingsFieldHint>{t("nightsForPerkHint")}</SettingsFieldHint>
                <label className="admin-settings-fields__full">
                  <span>{t("perkTitle")}</span>
                  <input
                    value={draft.perkTitle}
                    maxLength={120}
                    onChange={(e) => patchDraft({ perkTitle: e.target.value })}
                  />
                </label>
                <label className="admin-settings-fields__full">
                  <span>{t("perkDescription")}</span>
                  <textarea
                    rows={3}
                    maxLength={2000}
                    value={draft.perkDescription}
                    onChange={(e) => patchDraft({ perkDescription: e.target.value })}
                  />
                </label>
              </div>
            </FormSection>

            <FormSection title={t("appearance")} description={t("themeHint")} defaultOpen={false}>
              <div className="admin-settings-fields admin-settings-fields--2col">
                <label className="admin-settings-fields__full">
                  <span>{t("themeSource")}</span>
                  <select
                    value={draft.themeId}
                    onChange={(e) => patchDraft({ themeId: e.target.value as GuestAppThemeSource })}
                  >
                    <option value="inherit">{t("themeInherit")}</option>
                    {DESIGN_THEME_IDS.map((id) => (
                      <option key={id} value={id}>
                        {tThemes(`${id}.title`)}
                      </option>
                    ))}
                    <option value="custom">{t("themeCustom")}</option>
                  </select>
                </label>
                {draft.themeId === "custom" ? (
                  <>
                    <label>
                      <span>{t("primaryColor")}</span>
                      <input
                        type="color"
                        value={draft.primaryColor}
                        onChange={(e) => patchDraft({ primaryColor: e.target.value })}
                      />
                    </label>
                    <label>
                      <span>{t("accentColor")}</span>
                      <input
                        type="color"
                        value={draft.accentColor}
                        onChange={(e) => patchDraft({ accentColor: e.target.value })}
                      />
                    </label>
                  </>
                ) : null}
                <SettingsFieldHint className="admin-settings-fields__full">
                  {t("logoManaged")}{" "}
                  <Link href="/admin/settings/identity" className="underline">
                    {t("logoManagedLink")}
                  </Link>
                </SettingsFieldHint>
              </div>
            </FormSection>

            <FormSection title={t("features")} description={t("featuresHint")} defaultOpen={false}>
              <ul className="admin-settings-list">
                {draft.features.map((feature) => (
                  <li key={feature.id} className="admin-settings-list__row">
                    <span className="admin-settings-list__label">
                      {guestAppFeatureLabel(feature.id)}
                    </span>
                    <select
                      value={feature.state}
                      onChange={(e) =>
                        setFeatureState(feature.id, e.target.value as GuestAppFeatureState)
                      }
                    >
                      <option value="live">{t("stateLive")}</option>
                      <option value="hidden">{t("stateHidden")}</option>
                    </select>
                  </li>
                ))}
              </ul>
            </FormSection>
          </fieldset>
        </form>
      }
    />
  );
}
