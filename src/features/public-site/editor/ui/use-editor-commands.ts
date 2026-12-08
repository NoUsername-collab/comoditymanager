"use client";

import { useEffect } from "react";
import { useTranslations } from "next-intl";
import { firstPageActions } from "@/features/public-site/editor/model/editor-actions";
import {
  PUBLIC_SITE_EDITOR_TABS,
  type PublicSiteEditorTab,
} from "@/features/public-site/editor/model/editor-model";
import type { EditorPartKey } from "@/features/public-site/editor/model/editor-parts";
import { sectionField } from "@/features/public-site/editor/model/section-draft";
import {
  sectionsOf,
  type PublicSiteStudioDraft,
} from "@/features/public-site/editor/model/studio-draft";
import type { EditorActionStep } from "@/features/public-site/editor/model/editor-actions";
import { sectionKind } from "@/features/public-site/sections/kinds";
import type { EditorCommand } from "@/features/public-site/editor/ui/PublicSiteCommandPalette";
import type { EditorMode } from "@/features/public-site/editor/ui/use-editor-mode";

/** Ctrl+K (⌘K on a Mac) opens the search, from anywhere in the editor, fields included. */
export function useCommandShortcut(enabled: boolean, onOpen: () => void): void {
  useEffect(() => {
    if (!enabled) return;
    function onKey(event: KeyboardEvent) {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
      if (event.isComposing || event.key.toLowerCase() !== "k") return;
      // The browser would otherwise move to its own search bar.
      event.preventDefault();
      onOpen();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [enabled, onOpen]);
}

/**
 * What the Ctrl+K search lists: the jobs of the "What do you want to do?"
 * buttons, the places those leave out (tabs, header and footer, legal pages),
 * every section of the first page by its own name, and a few commands.
 * Listed in every mode: a part simple mode leaves out of the outline opens too.
 */
export function useEditorCommands({
  open,
  draft,
  readOnly,
  mode,
  setMode,
  goTo,
  runAction,
  openOnFirstPage,
  save,
  undo,
  redo,
  canUndo,
  canRedo,
  onQuickStart,
}: {
  /** Built only while the search is open. */
  open: boolean;
  draft: PublicSiteStudioDraft;
  readOnly: boolean;
  mode: EditorMode;
  setMode: (mode: EditorMode) => void;
  goTo: (tab: PublicSiteEditorTab, part?: EditorPartKey) => void;
  runAction: (step: EditorActionStep) => void;
  openOnFirstPage: (key: string) => void;
  save: () => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onQuickStart?: () => void;
}): EditorCommand[] {
  const te = useTranslations("admin.pages.publicSite.editor");
  if (!open) return [];

  const groupDo = te("search.groupDo");
  const groupPlaces = te("search.groupPlaces");
  const groupSections = te("search.groupSections");
  const groupCommands = te("search.groupCommands");
  const sections = sectionsOf(draft, null);

  const jobs: EditorCommand[] = firstPageActions(sections).map((action) => ({
    id: `do:${action.key}`,
    group: groupDo,
    label: te(`actions.${action.key}.name`),
    hint: te(`actions.${action.key}.desc`),
    run: () => runAction(action.step),
  }));

  const tabs: EditorCommand[] = PUBLIC_SITE_EDITOR_TABS.map((tab) => ({
    id: `tab:${tab}`,
    group: groupPlaces,
    label: te("search.tab", { name: te(`tabs.${tab}`) }),
    hint: te(`tabHints.${tab}`),
    run: () => goTo(tab),
  }));
  const parts: EditorCommand[] = [
    {
      id: "part:chrome",
      label: te("cards.chrome.name"),
      hint: te("cards.chrome.desc"),
      run: () => goTo("content", "chrome"),
    },
    {
      id: "part:contactBar",
      label: te("cards.contactBar.name"),
      hint: te("cards.contactBar.desc"),
      run: () => goTo("content", "contactBar"),
    },
    {
      id: "part:legal",
      label: te("legalTitle"),
      hint: te("legalDesc"),
      run: () => goTo("settings", "legal"),
    },
    {
      id: "part:pages",
      label: te("otherPagesTitle"),
      hint: te("otherPagesDesc"),
      run: () => goTo("settings", "pages"),
    },
  ].map((part) => ({ ...part, group: groupPlaces }));

  const sectionRows: EditorCommand[] = sections.map((section) => {
    const kindName = te(`cards.${section.type}.name`);
    const ownName = sectionKind(section.type).namedByTitle
      ? sectionField(section, draft.editLocale, "title").trim()
      : "";
    return {
      id: `section:${section.key}`,
      group: groupSections,
      label: ownName || kindName,
      hint: te(`cards.${section.type}.desc`),
      keywords: ownName ? [kindName] : undefined,
      run: () => openOnFirstPage(section.key),
    };
  });

  const commands: EditorCommand[] = [];
  if (!readOnly) {
    commands.push({ id: "cmd:save", group: groupCommands, label: te("search.save"), run: save });
    if (canUndo)
      commands.push({ id: "cmd:undo", group: groupCommands, label: te("undo"), run: undo });
    if (canRedo)
      commands.push({ id: "cmd:redo", group: groupCommands, label: te("redo"), run: redo });
  }
  commands.push(
    mode === "simple"
      ? {
          id: "cmd:advanced",
          group: groupCommands,
          label: te("search.toAdvanced"),
          hint: te("mode.advancedHint"),
          run: () => setMode("advanced"),
        }
      : {
          id: "cmd:simple",
          group: groupCommands,
          label: te("search.toSimple"),
          hint: te("mode.simpleHint"),
          run: () => setMode("simple"),
        },
  );
  if (onQuickStart) {
    commands.push({
      id: "cmd:quickStart",
      group: groupCommands,
      label: te("quickStart.open"),
      hint: te("quickStart.openHint"),
      run: onQuickStart,
    });
  }

  return [...jobs, ...sectionRows, ...parts, ...tabs, ...commands];
}
