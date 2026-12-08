"use client";

import type { MediaAsset } from "@/domain/media/types";
import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useTranslations } from "next-intl";
import type {
  PublicLocale,
  PublicSiteConfig,
  PublicStockCopy,
} from "@/features/public-site/domain/types";
import type { PensionContact } from "@/domain/settings/pension-identity";
import { AdminSubmitButton } from "@/components/admin/feedback/AdminSubmitButton";
import { SettingsAlerts, type SettingsAlert } from "@/components/admin/settings/SettingsAlerts";
import { useSettingsUnsavedWarning } from "@/hooks/useSettingsUnsavedWarning";
import { PublicSiteStudio } from "@/features/public-site/editor/ui/PublicSiteStudio";
import {
  useDraftHistory,
  useUndoShortcuts,
} from "@/features/public-site/editor/ui/use-draft-history";
import {
  keepEditLocale,
  useDraftPersistence,
} from "@/features/public-site/editor/ui/use-draft-persistence";
import { usePreviewFocusScroll } from "@/features/public-site/editor/ui/use-preview-focus-scroll";
import { useQuickStart } from "@/features/public-site/editor/ui/use-quick-start";
import { useStudioNavigation } from "@/features/public-site/editor/ui/use-studio-navigation";
import { useStudioPreview } from "@/features/public-site/editor/ui/use-studio-preview";
import { useStudioSave } from "@/features/public-site/editor/ui/use-studio-save";
import { useEditorMode, type EditorMode } from "@/features/public-site/editor/ui/use-editor-mode";
import {
  useCommandShortcut,
  useEditorCommands,
} from "@/features/public-site/editor/ui/use-editor-commands";
import { PublicSiteCommandPalette } from "@/features/public-site/editor/ui/PublicSiteCommandPalette";
import {
  PublicSiteEditorProvider,
  type PublicSiteEditorApi,
} from "@/features/public-site/editor/ui/PublicSiteEditorKit";
import { PublicSiteDesignPanel } from "@/features/public-site/editor/ui/PublicSiteDesignPanel";
import {
  applySiteTemplate,
  siteTemplate,
} from "@/features/public-site/editor/model/site-templates";
import { PublicSiteContentPanel } from "@/features/public-site/editor/ui/PublicSiteContentPanel";
import { PublicSiteTranslatePanel } from "@/features/public-site/editor/ui/PublicSiteTranslatePanel";
import { PublicSiteSettingsPanel } from "@/features/public-site/editor/ui/PublicSiteSettingsPanel";
import { PublicSitePublishControl } from "@/features/public-site/editor/ui/PublicSitePublishControl";
import { PublicSiteQuickStart } from "@/features/public-site/editor/ui/PublicSiteQuickStart";
import {
  quickStartAnswersFrom,
  PUBLIC_SITE_EDITOR_TABS,
} from "@/features/public-site/editor/model/editor-model";
import { tabsWithErrors } from "@/features/public-site/editor/model/editor-parts";
import {
  buildPublicSiteStudioDraft,
  patchStudioCopy,
  switchStudioLocale,
  type LocaleCopy,
  type PublicSiteStudioDraft,
} from "@/features/public-site/editor/model/studio-draft";
import "@/styles/features/admin/admin-public-site-editor.css";

/** For a value that never changes after the page loads. */
function noSubscribe(): () => void {
  return () => {};
}

/**
 * The site editor: wires the draft (with undo), where the operator is, the
 * preview, the save and the safety nets around it into the studio. Each of
 * those lives in its own `use-*` hook next to this file.
 */
export function PublicSiteSettingsForm({
  config,
  locale,
  primaryContact,
  readOnly = false,
  alerts = [],
  siteUrl,
  stockCopy,
  library: initialLibrary,
  roomTypes,
}: {
  /** Default texts per language, so progress can tell them from the operator's own. */
  stockCopy: PublicStockCopy;
  /** The photo library: galleries show its albums, and photos added here show at once. */
  library: MediaAsset[];
  roomTypes: { id: string; name: string }[];
  config: PublicSiteConfig;
  locale: string;
  primaryContact: PensionContact;
  readOnly?: boolean;
  alerts?: SettingsAlert[];
  siteUrl: string;
}) {
  const t = useTranslations("admin.pages.publicSite");
  const te = useTranslations("admin.pages.publicSite.editor");
  const [library, setLibrary] = useState(initialLibrary);
  // A site template shown in the preview before it is applied.
  const [templatePreview, setTemplatePreview] = useState<string | null>(null);
  // The language picked on the languages tab; the first other one when none is.
  const [translatePick, setTranslatePick] = useState<PublicLocale | null>(null);

  const {
    draft,
    setDraft: setDraftState,
    undo,
    redo,
    canUndo,
    canRedo,
  } = useDraftHistory(() => buildPublicSiteStudioDraft(config), keepEditLocale);
  useUndoShortcuts(!readOnly, undo, redo);
  // Typing updates `draft` at once; everything derived from the whole draft
  // follows on this deferred copy, so keystrokes stay quick.
  const settledDraft = useDeferredValue(draft);

  const [mode, setMode] = useEditorMode();
  const advanced = mode === "advanced";
  const nav = useStudioNavigation(draft, settledDraft, setDraftState);
  const { tab, goTo } = nav;
  const quickStart = useQuickStart({
    draft,
    photoCount: library.length,
    readOnly,
    onFinish: (apply) => {
      setDraftState(apply);
      nav.setTab("content");
    },
  });

  const copy = draft.copies[draft.editLocale];
  const translations = draft.locales.filter((loc) => loc !== draft.primaryLocale);
  const translateTarget =
    translatePick && translations.includes(translatePick)
      ? translatePick
      : (translations[0] ?? null);
  // Every screen writes in the main language; the languages tab writes, and the
  // preview shows, the language being translated into.
  const wantedLocale =
    tab === "translate" && translateTarget ? translateTarget : draft.primaryLocale;
  useEffect(() => {
    if (draft.editLocale !== wantedLocale) {
      setDraftState((d) => switchStudioLocale(d, wantedLocale), { record: false });
    }
  }, [draft.editLocale, wantedLocale, setDraftState]);

  const previewTemplate =
    tab === "design" && templatePreview ? siteTemplate(templatePreview) : undefined;
  const { draftInputJson, configWithLibrary, previewConfig, focus, preview, progress, readiness } =
    useStudioPreview({
      config,
      settledDraft,
      library,
      primaryContact,
      stockCopy,
      openKey: tab === "content" ? nav.openKey : null,
      activePage: nav.activePage,
      quickStart: { open: quickStart.open, answers: quickStart.answers },
      templatePreview: previewTemplate,
    });
  usePreviewFocusScroll(focus, preview, te("hiddenInPreview"));

  const initialSnapshot = useRef<string | null>(null);
  initialSnapshot.current ??= draftInputJson;
  // A keystroke the deferred copy has not caught up with yet still counts as unsaved.
  const dirty = draft !== settledDraft || draftInputJson !== initialSnapshot.current;

  const kept = useDraftPersistence({
    siteId: config.id,
    version: config.version,
    draft,
    dirty,
    readOnly,
    setDraft: setDraftState,
  });
  // Not while reloading to keep the edits: they come back after the reload.
  useSettingsUnsavedWarning(!readOnly && dirty && !kept.reloadingWithEdits);

  const saving = useStudioSave({
    config,
    versionRef: kept.versionRef,
    onSaved: ({ payload, draft: saved, version }) => {
      initialSnapshot.current = JSON.stringify(payload);
      kept.markSaved(saved, version);
    },
    onRefused: (target) => {
      // The refused field may sit in a drawer simple mode leaves out: show everything.
      setMode("advanced");
      goTo(target.tab, target.part);
    },
  });

  // Kept the same object until something in it changes, so the editors do not
  // all redraw when only the studio around them does (saving, the guide, a banner).
  const { openPage, activePage } = nav;
  const api = useMemo<PublicSiteEditorApi>(
    () => ({
      config: configWithLibrary,
      library,
      setLibrary,
      roomTypes,
      primaryContact,
      draft,
      copy,
      readOnly,
      setDraft: (update) => setDraftState(update),
      patchDraft: (partial) => setDraftState((d) => ({ ...d, ...partial })),
      patchCopy: (partial: Partial<LocaleCopy>) =>
        setDraftState((d) => patchStudioCopy(d, partial)),
      fieldError: saving.fieldError,
      templatePreview,
      setTemplatePreview,
      applyTemplate: (id) => {
        const template = siteTemplate(id);
        if (template) {
          setDraftState((d) => applySiteTemplate(d, template, () => crypto.randomUUID()));
        }
        setTemplatePreview(null);
        openPage(null);
      },
      activePage,
      setActivePage: openPage,
      advanced,
    }),
    [
      configWithLibrary,
      library,
      roomTypes,
      primaryContact,
      draft,
      copy,
      readOnly,
      setDraftState,
      saving.fieldError,
      templatePreview,
      openPage,
      activePage,
      advanced,
    ],
  );

  /** Language names mid-sentence: lower-case except in English. */
  function languageName(loc: PublicLocale): string {
    const name = t(`localeTab_${loc}`);
    return locale === "en" ? name : name.toLocaleLowerCase(locale);
  }

  // The guide is for setting a site up; once it is online it is only noise.
  const quickStartOffered = !readOnly && !config.published;

  /** Publish or hide in one gesture: flips the switch and saves everything. */
  function setPublished(published: boolean) {
    const next: PublicSiteStudioDraft = { ...draft, published };
    setDraftState(next);
    saving.save(next, () => setDraftState((d) => ({ ...d, published: !published })));
  }

  const errorTabs = tabsWithErrors(saving.fieldErrors);

  // Ctrl+K: search the editor's places and commands (not over the quick start guide).
  const [searchOpen, setSearchOpen] = useState(false);
  const openSearch = useCallback(() => setSearchOpen(true), []);
  useCommandShortcut(!quickStart.open, openSearch);
  const isMac = useSyncExternalStore(
    noSubscribe,
    () => /Mac|iPhone|iPad/.test(navigator.platform),
    () => false,
  );
  const commands = useEditorCommands({
    open: searchOpen,
    draft,
    readOnly,
    mode,
    setMode,
    goTo,
    runAction: nav.runAction,
    openOnFirstPage: nav.openOnFirstPage,
    save: () => saving.save(draft),
    undo,
    redo,
    canUndo,
    canRedo,
    onQuickStart: quickStartOffered ? quickStart.start : undefined,
  });

  return (
    <PublicSiteStudio
      editLocale={draft.editLocale !== draft.primaryLocale ? draft.editLocale : undefined}
      dirty={dirty}
      onPreviewPick={quickStart.open ? undefined : nav.pickFromPreview}
      wideForm={quickStart.open}
      preview={preview}
      publishControl={
        quickStart.open ? null : (
          <PublicSitePublishControl
            readiness={readiness}
            onGoTo={goTo}
            onPublish={setPublished}
            pending={saving.pending}
            dirty={dirty}
            published={draft.published}
            live={config.published}
            readOnly={readOnly}
            siteUrl={siteUrl}
            siteName={config.displayName}
          />
        )
      }
      saveControl={
        readOnly || quickStart.open ? null : (
          <>
            <span className="pub-site-studio__history">
              <button
                type="button"
                className="pub-site-studio__history-btn"
                onClick={undo}
                disabled={!canUndo}
                aria-label={te("undo")}
                title={te("undoShortcut")}
              >
                ↶
              </button>
              <button
                type="button"
                className="pub-site-studio__history-btn"
                onClick={redo}
                disabled={!canRedo}
                aria-label={te("redo")}
                title={te("redoShortcut")}
              >
                ↷
              </button>
            </span>
            <AdminSubmitButton
              form="public-site-studio-form"
              type="submit"
              variant="primary"
              size="sm"
              disabled={saving.pending}
            >
              {saving.pending ? t("saving") : t("save")}
            </AdminSubmitButton>
          </>
        )
      }
      banner={
        <>
          <SettingsAlerts alerts={alerts} />
          {kept.restorable ? (
            <div className="settings-unsaved-banner pub-site-studio__restore" role="status">
              <span>
                {te("localDraftFound", {
                  when: new Date(kept.restorable.savedAt).toLocaleString(locale, {
                    dateStyle: "short",
                    timeStyle: "short",
                  }),
                })}
              </span>
              <button type="button" onClick={kept.restore}>
                {te("localDraftRestore")}
              </button>
              <button type="button" onClick={kept.discard}>
                {te("localDraftDiscard")}
              </button>
            </div>
          ) : null}
          {kept.mergedAfterConflict ? (
            <p className="settings-unsaved-banner" role="status">
              {te("conflictMerged")}
            </p>
          ) : null}
          {saving.error ? (
            <div className="settings-alerts">
              <p className="settings-alerts__item settings-alerts__item--error" role="alert">
                {saving.error}
                {saving.conflict ? (
                  <>
                    {" "}
                    <button type="button" onClick={kept.reloadKeepingEdits}>
                      {te("conflictReload")}
                    </button>
                  </>
                ) : null}
              </p>
            </div>
          ) : null}
        </>
      }
      form={
        quickStart.open ? (
          <PublicSiteQuickStart
            initial={quickStartAnswersFrom(draft, library.length)}
            library={library}
            roomTypes={roomTypes}
            onLibraryChange={setLibrary}
            contact={previewConfig.contact}
            displayName={config.displayName}
            language={languageName(draft.primaryLocale)}
            otherLanguages={translations.map(languageName)}
            onChange={quickStart.setAnswers}
            onFinish={quickStart.finish}
            onClose={quickStart.close}
          />
        ) : (
          <>
            <PublicSiteCommandPalette
              open={searchOpen}
              onClose={() => setSearchOpen(false)}
              commands={commands}
            />
            <form
              id="public-site-studio-form"
              onSubmit={(event) => {
                event.preventDefault();
                saving.save(draft);
              }}
              className="pub-editor"
            >
              <div className="pub-editor-modebar">
                <p className="pub-editor-modebar__hint">{te(`mode.${mode}Hint`)}</p>
                <button
                  type="button"
                  className="pub-editor-search-btn"
                  onClick={openSearch}
                  aria-keyshortcuts={isMac ? "Meta+K" : "Control+K"}
                >
                  {te("search.button")}
                  <kbd>{isMac ? "⌘K" : "Ctrl K"}</kbd>
                </button>
                <div className="pub-editor-mode" role="radiogroup" aria-label={te("mode.aria")}>
                  {(["simple", "advanced"] as const satisfies readonly EditorMode[]).map(
                    (option) => (
                      <button
                        key={option}
                        type="button"
                        role="radio"
                        aria-checked={mode === option}
                        className="pub-editor-mode__option"
                        onClick={() => setMode(option)}
                      >
                        {te(`mode.${option}`)}
                      </button>
                    ),
                  )}
                </div>
              </div>

              <nav className="pub-editor-tabs" role="tablist" aria-label={te("tabsAria")}>
                {PUBLIC_SITE_EDITOR_TABS.map((key) => (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    id={`pub-editor-tab-${key}`}
                    aria-selected={tab === key}
                    aria-controls="pub-editor-panel"
                    className="pub-editor-tabs__tab"
                    data-error={errorTabs.has(key) ? "1" : undefined}
                    onClick={() => goTo(key)}
                  >
                    <span className="pub-editor-tabs__label">{te(`tabs.${key}`)}</span>
                  </button>
                ))}
              </nav>

              <fieldset
                disabled={readOnly}
                id="pub-editor-panel"
                role="tabpanel"
                aria-labelledby={`pub-editor-tab-${tab}`}
                className="pub-editor__panel"
              >
                {tab !== "content" ? (
                  <p className="pub-editor-tabhint">{te(`tabHints.${tab}`)}</p>
                ) : null}
                <PublicSiteEditorProvider value={api}>
                  {tab === "design" ? <PublicSiteDesignPanel /> : null}
                  {tab === "content" ? (
                    <PublicSiteContentPanel
                      openKey={nav.openKey}
                      onOpenKeyChange={nav.setOpenKey}
                      scrollSeq={nav.scrollSeq}
                      onGoTo={goTo}
                      onAction={nav.runAction}
                      newPage={nav.newPage}
                      onNewPageChange={nav.setNewPage}
                      onQuickStart={quickStartOffered ? quickStart.start : undefined}
                    />
                  ) : null}
                  {tab === "settings" ? (
                    <PublicSiteSettingsPanel
                      openKey={nav.settingsKey}
                      onOpenKeyChange={nav.setSettingsKey}
                    />
                  ) : null}
                  {tab === "translate" ? (
                    <PublicSiteTranslatePanel
                      stock={stockCopy}
                      progress={progress}
                      target={translateTarget}
                      onTargetChange={setTranslatePick}
                    />
                  ) : null}
                </PublicSiteEditorProvider>
              </fieldset>
            </form>
          </>
        )
      }
    />
  );
}
