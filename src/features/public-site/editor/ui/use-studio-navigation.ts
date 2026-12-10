"use client";

import { useCallback, useState } from "react";
import {
  editKeyFromPreviewTarget,
  type PublicSiteEditorTab,
} from "@/features/public-site/editor/model/editor-model";
import { editorPartTab, isEditorPartKey } from "@/features/public-site/editor/model/editor-parts";
import {
  sectionsOf,
  withSections,
  type PublicSiteStudioDraft,
} from "@/features/public-site/editor/model/studio-draft";
import { addSectionDraft } from "@/features/public-site/editor/model/section-draft";
import type { EditorActionStep } from "@/features/public-site/editor/model/editor-actions";
import type { SettingsPartKey } from "@/features/public-site/editor/ui/PublicSiteSettingsPanel";

/**
 * Where the operator is in the editor: the tab, the part opened on it, and the
 * page shown on the Page tab and in the preview. Also runs the "What do you
 * want to do?" steps, for the buttons and the Ctrl+K search alike.
 */
export function useStudioNavigation(
  draft: PublicSiteStudioDraft,
  /** The deferred draft the preview renders from. */
  settledDraft: PublicSiteStudioDraft,
  /** Adds a section when a step asks for one. */
  setDraft: (update: (draft: PublicSiteStudioDraft) => PublicSiteStudioDraft) => void,
) {
  const [tab, setTab] = useState<PublicSiteEditorTab>("content");
  // Null shows the page outline; a key opens that part on its own screen.
  const [openKey, setOpenKey] = useState<string | null>(null);
  // The page shown on the Page tab and in the preview: null for the first page.
  const [activePageState, setActivePageState] = useState<string | null>(null);
  const [settingsKey, setSettingsKey] = useState<SettingsPartKey | null>(null);
  // Bumped when the preview asks to open a part, so it scrolls even if already open.
  const [scrollSeq, setScrollSeq] = useState(0);
  // The form for a new page, shown on the Page tab in place of the outline.
  const [newPage, setNewPage] = useState(false);

  // A page taken away (or never saved, after a reload) falls back to the first page.
  const activePage =
    activePageState && settledDraft.pages.some((page) => page.key === activePageState)
      ? activePageState
      : null;

  /**
   * Switch tab, and open a part there: a part from `editor-parts.ts` ("hero",
   * "contact") or a section type ("gallery").
   */
  function goTo(next: PublicSiteEditorTab, part?: string) {
    setTab(next);
    setNewPage(false);
    const fixed = part && isEditorPartKey(part) && editorPartTab(part) === next ? part : null;
    if (next === "settings") setSettingsKey(fixed as SettingsPartKey | null);
    if (next === "content" && part) {
      // Parts named here (the hero, a section kind) are on the first page.
      setActivePageState(null);
      setOpenKey(fixed ?? draft.sections.find((row) => row.type === part)?.key ?? null);
    }
    document.querySelector(".pub-site-studio__form")?.scrollTo({ top: 0 });
  }

  /** Opens a part of the first page on the Page tab. */
  function openOnFirstPage(key: string) {
    setTab("content");
    setNewPage(false);
    setActivePageState(null);
    setOpenKey(key);
    setScrollSeq((n) => n + 1);
  }

  /** Does what a "What do you want to do?" button (or its search result) says. */
  function runAction(step: EditorActionStep) {
    if (step.kind === "open") goTo(step.tab, step.part);
    else if (step.kind === "openSection") openOnFirstPage(step.key);
    else if (step.kind === "addSection") {
      const key = crypto.randomUUID();
      setDraft((d) => {
        const next = addSectionDraft(sectionsOf(d, null), step.type, key);
        return next ? withSections(d, null, next) : d;
      });
      openOnFirstPage(key);
    } else {
      setTab("content");
      setOpenKey(null);
      setNewPage(true);
    }
  }

  /** A click in the preview opens the part under it; true when one opened. */
  function pickFromPreview(target: Element): boolean {
    const key = editKeyFromPreviewTarget(target, { sections: sectionsOf(draft, activePage) });
    if (!key) return false;
    setTab("content");
    setOpenKey(key);
    setScrollSeq((n) => n + 1);
    return true;
  }

  /** Show another page; its outline opens closed. Stable, for the editor's shared context. */
  const openPage = useCallback((key: string | null) => {
    setActivePageState(key);
    setOpenKey(null);
  }, []);

  return {
    tab,
    setTab,
    openKey,
    setOpenKey,
    settingsKey,
    setSettingsKey,
    scrollSeq,
    activePage,
    goTo,
    runAction,
    openOnFirstPage,
    newPage,
    setNewPage,
    pickFromPreview,
    openPage,
  };
}
