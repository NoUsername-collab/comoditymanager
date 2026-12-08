"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import {
  PUBLIC_LOCALES,
  type PublicLocale,
  type PublicStockCopy,
} from "@/features/public-site/domain/types";
import {
  missingCount,
  rowMissing,
  setTranslation,
  translationGroups,
  type TranslationGroup,
  type TranslationRow,
} from "@/features/public-site/editor/model/translation";
import {
  addSiteLocale,
  removeSiteLocale,
  setPrimaryLocale,
} from "@/features/public-site/editor/model/studio-draft";
import { usePublicSiteEditor } from "@/features/public-site/editor/ui/PublicSiteEditorKit";

/** Lines a box needs for the longer of the two texts, a few at most. */
function rowsFor(...texts: string[]): number {
  const lines = Math.max(
    ...texts.map((text) =>
      text.split("\n").reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / 56)), 0),
    ),
  );
  return Math.min(10, Math.max(1, lines));
}

/**
 * The site's languages and their translations. The operator writes the site in
 * its main language everywhere else; here they pick which other languages
 * visitors can choose and translate each one, the main language beside it.
 * Typing here is the same edit as in the text's own screen, so undo, the
 * preview and the save all follow.
 */
export function PublicSiteTranslatePanel({
  stock,
  progress,
  target,
  onTargetChange,
}: {
  /** The site's default texts, which do not count as a translation of the operator's own. */
  stock: PublicStockCopy;
  /** Each language's progress. */
  progress: Record<PublicLocale, number>;
  /** The language being translated into; null while the site is in its main language only. */
  target: PublicLocale | null;
  onTargetChange: (locale: PublicLocale) => void;
}) {
  const t = useTranslations("admin.pages.publicSite");
  const te = useTranslations("admin.pages.publicSite.editor");
  const { draft, setDraft, readOnly } = usePublicSiteEditor();
  const [onlyMissing, setOnlyMissing] = useState(false);
  const primary = draft.primaryLocale;
  const language = (locale: PublicLocale) => t(`localeTab_${locale}`);
  const translations = draft.locales.filter((locale) => locale !== primary);
  const addable = PUBLIC_LOCALES.filter((locale) => !draft.locales.includes(locale));

  return (
    <div className="pub-translate">
      <section className="pub-langs" aria-label={te("translate.languagesAria")}>
        <ul className="pub-langs__list">
          <li className="pub-langs__item pub-langs__item--primary">
            <span className="pub-langs__name">{language(primary)}</span>
            <span className="pub-langs__badge">{te("translate.primary")}</span>
          </li>
          {translations.map((locale) => (
            <li
              key={locale}
              className="pub-langs__item"
              data-active={locale === target ? "1" : undefined}
            >
              <button
                type="button"
                className="pub-langs__pick"
                aria-pressed={locale === target}
                onClick={() => onTargetChange(locale)}
              >
                <span className="pub-langs__name">{language(locale)}</span>
                <span
                  className="pub-langs__progress"
                  data-complete={progress[locale] === 100 ? "1" : undefined}
                >
                  {progress[locale] === 100
                    ? te("translate.complete")
                    : te("translate.percent", { percent: progress[locale] })}
                </span>
              </button>
              {readOnly ? null : (
                <button
                  type="button"
                  className="pub-langs__remove"
                  onClick={() => setDraft((d) => removeSiteLocale(d, locale))}
                  aria-label={te("translate.remove", { language: language(locale) })}
                  title={te("translate.removeHint")}
                >
                  ×
                </button>
              )}
            </li>
          ))}
        </ul>

        {readOnly || addable.length === 0 ? null : (
          <div className="pub-langs__add">
            {addable.map((locale) => (
              <button
                key={locale}
                type="button"
                className="pub-langs__add-btn"
                onClick={() => {
                  setDraft((d) => addSiteLocale(d, locale));
                  onTargetChange(locale);
                }}
              >
                {te("translate.add", { language: language(locale) })}
              </button>
            ))}
          </div>
        )}

        <p className="pub-langs__hint">
          {translations.length === 0
            ? te("translate.onlyPrimary", { language: language(primary) })
            : te("translate.fallbackHint", { language: language(primary) })}
        </p>

        {readOnly || translations.length === 0 ? null : (
          <label className="pub-langs__primary">
            <span>{te("translate.primaryLabel")}</span>
            <select
              value={primary}
              onChange={(e) => setDraft((d) => setPrimaryLocale(d, e.target.value as PublicLocale))}
            >
              {draft.locales.map((locale) => (
                <option key={locale} value={locale}>
                  {language(locale)}
                </option>
              ))}
            </select>
          </label>
        )}
      </section>

      {target ? (
        <TranslationRows
          from={primary}
          to={target}
          stock={stock}
          onlyMissing={onlyMissing}
          onOnlyMissingChange={setOnlyMissing}
        />
      ) : null}
    </div>
  );
}

/** Every text of the site, the main language beside the one being written. */
function TranslationRows({
  from,
  to,
  stock,
  onlyMissing: missingOnly,
  onOnlyMissingChange,
}: {
  from: PublicLocale;
  to: PublicLocale;
  stock: PublicStockCopy;
  onlyMissing: boolean;
  onOnlyMissingChange: (value: boolean) => void;
}) {
  const t = useTranslations("admin.pages.publicSite");
  const te = useTranslations("admin.pages.publicSite.editor");
  const { draft, setDraft, readOnly: locked } = usePublicSiteEditor();
  const name = (locale: PublicLocale) => t(`localeTab_${locale}`);
  const stockCopy = stock;
  const groups = translationGroups(draft, from, to, stockCopy);
  const missing = missingCount(groups);
  const shown = groups
    .map((group) => ({
      ...group,
      rows: missingOnly ? group.rows.filter(rowMissing) : group.rows,
    }))
    .filter((group) => group.rows.length > 0);

  const groupTitle = (group: TranslationGroup) =>
    group.part
      ? te(`translate.parts.${group.part}`)
      : group.page
        ? te("translate.pageGroup", { name: group.page.title })
        : group.section!.title || te(`cards.${group.section!.type}.name`);
  const rowLabel = (row: TranslationRow) => {
    const label = te(`translate.fields.${row.field}`);
    return row.itemIndex ? te("translate.inItem", { index: row.itemIndex, label }) : label;
  };

  return (
    <>
      <div className="pub-translate__bar">
        <p className="pub-translate__from">
          {te("translate.direction", { from: name(from), to: name(to) })}
        </p>
        <label className="pub-translate__filter">
          <input
            type="checkbox"
            checked={missingOnly}
            onChange={(e) => onOnlyMissingChange(e.target.checked)}
          />
          <span>{te("translate.onlyMissing", { count: missing })}</span>
        </label>
      </div>

      {shown.length === 0 ? (
        <p className="pub-editor-tabhint" role="status">
          {missing === 0
            ? te("translate.allDone", { language: name(to) })
            : te("translate.nothing")}
        </p>
      ) : null}

      {shown.map((group) => (
        <section key={group.id} className="pub-translate__group" aria-label={groupTitle(group)}>
          <h3 className="pub-translate__group-title">{groupTitle(group)}</h3>
          <div className="pub-translate__head" aria-hidden>
            <span>{name(from)}</span>
            <span>{name(to)}</span>
          </div>
          {group.rows.map((row) => {
            const id = `pub-translate-${row.path.replace(/[^a-z0-9]/gi, "-")}`;
            const todo = rowMissing(row);
            return (
              <div
                key={row.path}
                className="pub-translate__row"
                data-missing={todo ? "1" : undefined}
              >
                <label className="pub-translate__label" htmlFor={id}>
                  {rowLabel(row)}
                  {todo ? <em className="pub-translate__todo">{te("translate.todo")}</em> : null}
                </label>
                <p className="pub-translate__source" lang={from}>
                  {row.source || (
                    <span className="pub-translate__empty">{te("translate.emptySource")}</span>
                  )}
                </p>
                <textarea
                  id={id}
                  className="pub-translate__input"
                  lang={to}
                  rows={rowsFor(row.source, row.target)}
                  value={row.target}
                  readOnly={locked}
                  onChange={(e) => {
                    const value = e.target.value;
                    setDraft((d) => setTranslation(d, to, row.path, value));
                  }}
                />
              </div>
            );
          })}
        </section>
      ))}
    </>
  );
}
