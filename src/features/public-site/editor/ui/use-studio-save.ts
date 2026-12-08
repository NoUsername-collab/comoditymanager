"use client";

import { useCallback, useState, useTransition, type RefObject } from "react";
import { useTranslations } from "next-intl";
import { useAdminFx } from "@/components/admin/feedback/AdminToastProvider";
import type { PublicSiteConfig } from "@/features/public-site/domain/types";
import { savePublicSiteSettingsAction } from "@/features/settings/actions/public-site";
import {
  firstErrorTarget,
  type FieldErrorTarget,
} from "@/features/public-site/editor/model/editor-parts";
import {
  mergeStudioToInput,
  type PublicSiteStudioDraft,
} from "@/features/public-site/editor/model/studio-draft";

type SavePayload = ReturnType<typeof mergeStudioToInput>;

/**
 * Saving the whole site at once, as one version: what the server refused
 * (a message, a colleague's newer version, fields), and where to go to fix it.
 */
export function useStudioSave({
  config,
  versionRef,
  onSaved,
  onRefused,
}: {
  config: PublicSiteConfig;
  /** The saved version the work is based on; the server refuses an older one. */
  versionRef: RefObject<number | null>;
  onSaved: (saved: { payload: SavePayload; draft: PublicSiteStudioDraft; version: number }) => void;
  /** The first refused field's place, to open it. */
  onRefused: (target: FieldErrorTarget) => void;
}) {
  const t = useTranslations("admin.pages.publicSite");
  const { showToast } = useAdminFx();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  /** The first error for these paths, or for a field inside one of them. */
  const fieldError = useCallback(
    (...paths: string[]): string | undefined => {
      for (const path of paths) {
        if (fieldErrors[path]) return fieldErrors[path];
      }
      const key = Object.keys(fieldErrors).find((candidate) =>
        paths.some((path) => candidate.startsWith(`${path}.`)),
      );
      return key ? fieldErrors[key] : undefined;
    },
    [fieldErrors],
  );

  function save(next: PublicSiteStudioDraft, onFail?: () => void) {
    setError(null);
    setConflict(false);
    setFieldErrors({});
    const payload = mergeStudioToInput({ config, draft: next });
    startTransition(async () => {
      const result = await savePublicSiteSettingsAction(payload, versionRef.current);
      if (!result.ok) {
        onFail?.();
        setError(result.error);
        setConflict(result.conflict === true);
        const errors = result.fieldErrors ?? {};
        setFieldErrors(errors);
        const target = firstErrorTarget(errors);
        if (target) onRefused(target);
      } else {
        onSaved({ payload, draft: next, version: result.version });
        // The action already sent the refreshed page along; no navigation needed.
        showToast({ kind: "success", title: t("saved") });
      }
    });
  }

  return { save, pending, error, conflict, fieldErrors, fieldError };
}
