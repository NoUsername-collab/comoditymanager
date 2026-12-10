"use client";

import { useTranslations } from "next-intl";
import { guestRetentionChoices } from "@/domain/guest/privacy";
import { updateGuestRetentionAction } from "@/features/guests/privacy-actions";
import { useSettingsDraft } from "@/hooks/useSettingsDraft";
import { SettingsDraftSaveBar } from "@/components/admin/settings/SettingsDraftSaveBar";

/** How long guests' identity documents are kept after their last stay; saved with the bottom bar. */
export function GuestRetentionPanel({ months, country }: { months: number; country: string }) {
  const t = useTranslations("admin.guests.privacy");
  const draft = useSettingsDraft({ months }, async (values) => {
    const result = await updateGuestRetentionAction(values.months);
    return result.ok ? { ok: true } : { ok: false, error: t(`errors.${result.error}`) };
  });
  // Never shorter than the law allows in the property's country (5 years in Romania).
  const allowed = guestRetentionChoices(country);
  const choices: number[] = allowed.includes(months)
    ? allowed
    : [...allowed, months].sort((a, b) => a - b);

  return (
    <div className="flex flex-col gap-2">
      <label className="flex flex-col gap-1 text-sm">
        {t("retentionLabel")}
        <select
          className="checkin-field__input checkin-field__input--narrow"
          value={draft.values.months}
          disabled={draft.saving}
          onChange={(e) => draft.set("months", Number(e.target.value))}
        >
          {choices.map((m) => (
            <option key={m} value={m}>
              {t("retentionMonths", { count: m })}
            </option>
          ))}
        </select>
      </label>
      <p className="m-0 text-sm text-[var(--admin-text-muted)]">{t("retentionHint")}</p>
      <SettingsDraftSaveBar draft={draft} errorFallback={t("errors.retention_invalid")} />
    </div>
  );
}
