"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import "@/features/checkin/ui/import-checkin-styles";
import { updateCheckinSettingsAction } from "@/features/checkin/actions";
import type { CheckinSettings } from "@/domain/checkin/types";
import type { TenantCountry } from "@/domain/fiscal/country-fiscal-profile";
import { settingsPartialChanged, useSettingsSaveFeedback } from "@/hooks/useSettingsSaveFeedback";
import { useSettingsDraft } from "@/hooks/useSettingsDraft";
import { SettingsDraftSaveBar } from "@/components/admin/settings/SettingsDraftSaveBar";
import { SettingRow } from "@/components/admin/settings/SettingRow";

type Props = {
  settings: CheckinSettings;
  /** The property's country, for what its law asks of the identity data. */
  country: TenantCountry;
};

/** Number field kept in the page draft; it is saved with the bottom bar. */
function NumberSetting({
  value,
  min,
  max,
  onChange,
}: {
  value: number;
  min?: number;
  max?: number;
  onChange: (value: number) => void;
}) {
  return (
    <input
      type="number"
      inputMode="numeric"
      className="checkin-field__input"
      min={min}
      max={max}
      value={Number.isFinite(value) ? value : ""}
      onChange={(e) => onChange(Number(e.target.value) || 0)}
    />
  );
}

function appendFormValue(fd: FormData, key: string, value: unknown) {
  if (typeof value === "boolean") {
    fd.set(key, value ? "true" : "false");
    return;
  }
  if (value == null) {
    fd.set(key, "");
    return;
  }
  fd.set(key, String(value));
}

export function CheckinSettingsPanel({ settings: initial, country }: Props) {
  const t = useTranslations("admin.pages.settings.checkin");
  const { notifySuccess, notifyError } = useSettingsSaveFeedback();
  const [settings, setSettings] = useState<CheckinSettings>(initial);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  useEffect(() => {
    setSettings(initial);
    settingsRef.current = initial;
  }, [initial]);

  const savePartial = useCallback(
    async (partial: Partial<CheckinSettings>): Promise<{ ok: boolean; error?: string }> => {
      const current = settingsRef.current;
      if (!settingsPartialChanged(current, partial)) {
        return { ok: true };
      }

      const updated = { ...current, ...partial };
      settingsRef.current = updated;
      setSettings(updated);

      const fd = new FormData();
      for (const [key, value] of Object.entries(partial)) {
        appendFormValue(fd, key, value);
      }

      try {
        const result = await updateCheckinSettingsAction(fd);
        if (result.ok) {
          notifySuccess(t("saved"));
          return { ok: true };
        }

        notifyError(t("saveError"), result.error ?? "");
        setSettings(current);
        settingsRef.current = current;
        return { ok: false, error: result.error ?? t("saveError") };
      } catch (e) {
        const message = e instanceof Error ? e.message : t("saveError");
        notifyError(t("saveError"), message);
        setSettings(current);
        settingsRef.current = current;
        return { ok: false, error: message };
      }
    },
    [notifyError, notifySuccess, t],
  );

  /**
   * Every rule on the page waits in one draft, choices and amounts alike, and
   * is saved with the bottom bar, as on every settings page.
   */
  const draft = useSettingsDraft(
    settings as CheckinSettings & Record<string, unknown>,
    (_values, changed) => savePartial(changed as Partial<CheckinSettings>),
  );
  const view = draft.values;
  const change = (partial: Partial<CheckinSettings>) => {
    for (const [key, value] of Object.entries(partial)) {
      draft.set(key as keyof typeof view, value as never);
    }
  };

  return (
    <div className="checkin-settings">
      {/* ── Identitate & documente ──────────────────────────── */}
      <div className="checkin-settings__section">
        <div className="checkin-settings__section-header">
          <span className="checkin-settings__section-title">{t("sectionIdentity")}</span>
          <span className="checkin-settings__section-desc">{t("sectionIdentityDesc")}</span>
        </div>

        <SettingRow label={t("docRule")} description={t("docRuleDesc")}>
          <select
            className="checkin-field__input"
            value={view.checkin_doc_rule}
            onChange={(e) =>
              change({
                checkin_doc_rule: e.target.value as CheckinSettings["checkin_doc_rule"],
              })
            }
          >
            <option value="required">{t("ruleRequired")}</option>
            <option value="recommended">{t("ruleRecommended")}</option>
            <option value="optional">{t("ruleOptional")}</option>
          </select>
        </SettingRow>

        <SettingRow
          label={t("cnpRule")}
          description={
            country === "RO" ? `${t("cnpRuleDesc")} ${t("cnpRuleRo")}` : t("cnpRuleDesc")
          }
        >
          <select
            className="checkin-field__input"
            value={view.checkin_cnp_rule}
            onChange={(e) =>
              change({
                checkin_cnp_rule: e.target.value as CheckinSettings["checkin_cnp_rule"],
              })
            }
          >
            <option value="required">{t("ruleRequired")}</option>
            <option value="recommended">{t("ruleRecommended")}</option>
            <option value="optional">{t("ruleOptional")}</option>
          </select>
        </SettingRow>

        <SettingRow label={t("phoneRule")} description={t("phoneRuleDesc")}>
          <select
            className="checkin-field__input"
            value={view.checkin_phone_rule}
            onChange={(e) =>
              change({
                checkin_phone_rule: e.target.value as CheckinSettings["checkin_phone_rule"],
              })
            }
          >
            <option value="required">{t("ruleRequired")}</option>
            <option value="recommended">{t("ruleRecommended")}</option>
            <option value="optional">{t("ruleOptional")}</option>
          </select>
        </SettingRow>
      </div>

      {/* ── Plată ───────────────────────────────────────────── */}
      <div className="checkin-settings__section">
        <div className="checkin-settings__section-header">
          <span className="checkin-settings__section-title">{t("sectionPayment")}</span>
          <span className="checkin-settings__section-desc">{t("sectionPaymentDesc")}</span>
        </div>

        <SettingRow label={t("paymentRule")} description={t("paymentRuleDesc")}>
          <select
            className="checkin-field__input"
            value={view.checkin_payment_rule}
            onChange={(e) =>
              change({
                checkin_payment_rule: e.target.value as CheckinSettings["checkin_payment_rule"],
              })
            }
          >
            <option value="full">{t("paymentFull")}</option>
            <option value="partial">{t("paymentPartial")}</option>
            <option value="at_checkout">{t("paymentAtCheckout")}</option>
          </select>
        </SettingRow>

        {view.checkin_payment_rule === "partial" && (
          <SettingRow label={t("minPaymentPct")}>
            <NumberSetting
              min={1}
              max={100}
              value={view.checkin_min_payment_pct}
              onChange={(v) => draft.set("checkin_min_payment_pct", v)}
            />
          </SettingRow>
        )}

        <SettingRow label={t("checkoutBlockUnpaid")} description={t("checkoutBlockUnpaidDesc")}>
          <label className="checkin-toggle">
            <input
              type="checkbox"
              checked={view.checkout_block_unpaid}
              onChange={(e) => change({ checkout_block_unpaid: e.target.checked })}
            />
            <span className="checkin-toggle__slider" />
          </label>
        </SettingRow>

        <SettingRow label={t("deposit")} description={t("depositDesc")}>
          <label className="checkin-toggle">
            <input
              type="checkbox"
              checked={view.checkin_deposit}
              onChange={(e) => change({ checkin_deposit: e.target.checked })}
            />
            <span className="checkin-toggle__slider" />
          </label>
        </SettingRow>

        {view.checkin_deposit && (
          <SettingRow label={t("depositAmount")}>
            <NumberSetting
              min={0}
              value={view.checkin_deposit_amount}
              onChange={(v) => draft.set("checkin_deposit_amount", v)}
            />
          </SettingRow>
        )}
      </div>

      {/* Schedule */}
      <div className="checkin-settings__section">
        <div className="checkin-settings__section-header">
          <span className="checkin-settings__section-title">{t("sectionArrivals")}</span>
          <span className="checkin-settings__section-desc">{t("sectionScheduleManaged")}</span>
        </div>

        <SettingRow label={t("walkinAllowed")} description={t("walkinAllowedDesc")}>
          <label className="checkin-toggle">
            <input
              type="checkbox"
              checked={view.walkin_allowed}
              onChange={(e) => change({ walkin_allowed: e.target.checked })}
            />
            <span className="checkin-toggle__slider" />
          </label>
        </SettingRow>

        <SettingRow label={t("earlyCheckinAllowed")} description={t("earlyCheckinAllowedDesc")}>
          <label className="checkin-toggle">
            <input
              type="checkbox"
              checked={view.early_checkin_allowed}
              onChange={(e) => change({ early_checkin_allowed: e.target.checked })}
            />
            <span className="checkin-toggle__slider" />
          </label>
        </SettingRow>

        {view.early_checkin_allowed && (
          <SettingRow label={t("earlyCheckinFee")} description={t("policyFeeHint")}>
            <NumberSetting
              min={0}
              value={view.early_checkin_fee}
              onChange={(v) => draft.set("early_checkin_fee", v)}
            />
          </SettingRow>
        )}

        <SettingRow label={t("earlyCheckoutAllowed")} description={t("earlyCheckoutAllowedDesc")}>
          <label className="checkin-toggle">
            <input
              type="checkbox"
              checked={view.early_checkout_allowed}
              onChange={(e) => change({ early_checkout_allowed: e.target.checked })}
            />
            <span className="checkin-toggle__slider" />
          </label>
        </SettingRow>

        {view.early_checkout_allowed && (
          <SettingRow label={t("earlyCheckoutFee")} description={t("policyFeeHint")}>
            <NumberSetting
              min={0}
              value={view.early_checkout_fee}
              onChange={(v) => draft.set("early_checkout_fee", v)}
            />
          </SettingRow>
        )}

        <SettingRow label={t("lateCheckoutAllowed")} description={t("lateCheckoutAllowedDesc")}>
          <label className="checkin-toggle">
            <input
              type="checkbox"
              checked={view.late_checkout_allowed}
              onChange={(e) => change({ late_checkout_allowed: e.target.checked })}
            />
            <span className="checkin-toggle__slider" />
          </label>
        </SettingRow>

        {view.late_checkout_allowed && (
          <SettingRow label={t("lateCheckoutFee")} description={t("policyFeeHint")}>
            <NumberSetting
              min={0}
              value={view.late_checkout_fee}
              onChange={(v) => draft.set("late_checkout_fee", v)}
            />
          </SettingRow>
        )}
      </div>

      {/* ── Setări avansate (închise din start) ─────────────── */}
      <details className="checkin-settings__section checkin-settings__advanced">
        <summary className="checkin-settings__section-header">
          <span className="checkin-settings__section-title">{t("advancedTitle")}</span>
          <span className="checkin-settings__section-desc">{t("advancedHint")}</span>
        </summary>

        <SettingRow label={t("keyRule")} description={t("keyRuleDesc")}>
          <select
            className="checkin-field__input"
            value={view.checkin_key_rule}
            onChange={(e) =>
              change({
                checkin_key_rule: e.target.value as CheckinSettings["checkin_key_rule"],
              })
            }
          >
            <option value="always">{t("keyRuleAlways")}</option>
            <option value="id_verified">{t("keyRuleIdVerified")}</option>
            <option value="paid">{t("keyRulePaid")}</option>
          </select>
        </SettingRow>

        <SettingRow label={t("groupMode")} description={t("groupModeDesc")}>
          <select
            className="checkin-field__input"
            value={view.group_checkin_mode}
            onChange={(e) =>
              change({
                group_checkin_mode: e.target.value as CheckinSettings["group_checkin_mode"],
              })
            }
          >
            <option value="rep">{t("groupRep")}</option>
            <option value="individual">{t("groupIndividual")}</option>
            <option value="per_room">{t("groupPerRoom")}</option>
            <option value="both">{t("groupBoth")}</option>
          </select>
        </SettingRow>

        <SettingRow label={t("idsPerRoom")} description={t("idsPerRoomDesc")}>
          <select
            className="checkin-field__input"
            value={view.checkin_ids_per_room}
            onChange={(e) =>
              change({
                checkin_ids_per_room: e.target.value as CheckinSettings["checkin_ids_per_room"],
              })
            }
          >
            <option value="one">{t("idsPerRoomOne")}</option>
            <option value="two_non_family">{t("idsPerRoomTwoNonFamily")}</option>
          </select>
        </SettingRow>

        <SettingRow
          label={t("allowPostCheckoutEdits")}
          description={t("allowPostCheckoutEditsDesc")}
        >
          <label className="checkin-toggle">
            <input
              type="checkbox"
              checked={view.allow_post_checkout_edits}
              onChange={(e) => change({ allow_post_checkout_edits: e.target.checked })}
            />
            <span className="checkin-toggle__slider" />
          </label>
        </SettingRow>
      </details>

      <SettingsDraftSaveBar draft={draft} errorFallback={t("saveError")} />
    </div>
  );
}
