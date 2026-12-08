"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import type {
  EditorActionKey,
  EditorActionStep,
} from "@/features/public-site/editor/model/editor-actions";

export type EditorActionButton = {
  key: EditorActionKey;
  primary: boolean;
  step: EditorActionStep;
};

/**
 * "What do you want to do?": big buttons for the editor's common jobs, so an
 * owner who does not know where things live gets there in one press. The
 * first few show at once; the rest wait behind "More".
 */
export function PublicSiteActions({
  actions,
  onRun,
}: {
  actions: readonly EditorActionButton[];
  onRun: (step: EditorActionStep) => void;
}) {
  const t = useTranslations("admin.pages.publicSite.editor.actions");
  const [all, setAll] = useState(false);
  const hasMore = actions.some((action) => !action.primary);
  const shown = all ? actions : actions.filter((action) => action.primary);

  return (
    <section className="pub-actions" aria-labelledby="pub-actions-title">
      <h3 id="pub-actions-title" className="pub-actions__title">
        {t("title")}
      </h3>
      <ul className="pub-actions__grid">
        {shown.map((action) => (
          <li key={action.key}>
            <button
              type="button"
              className="pub-actions__btn"
              data-action={action.key}
              onClick={() => onRun(action.step)}
            >
              <strong>{t(`${action.key}.name`)}</strong>
              <span>{t(`${action.key}.desc`)}</span>
            </button>
          </li>
        ))}
      </ul>
      {hasMore ? (
        <button
          type="button"
          className="pub-actions__more"
          aria-expanded={all}
          onClick={() => setAll((open) => !open)}
        >
          {all ? t("fewer") : t("more")}
        </button>
      ) : null}
    </section>
  );
}
