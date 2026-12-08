"use client";

import { useEffect, useRef, useState } from "react";
import {
  mergeStudioDrafts,
  switchStudioLocale,
  type PublicSiteStudioDraft,
} from "@/features/public-site/editor/model/studio-draft";

type SetDraft = (
  update: PublicSiteStudioDraft | ((current: PublicSiteStudioDraft) => PublicSiteStudioDraft),
  options?: { record?: boolean },
) => void;

/** Undo and redo step through the content; the language being edited stays put. */
export function keepEditLocale(
  from: PublicSiteStudioDraft,
  to: PublicSiteStudioDraft,
): PublicSiteStudioDraft {
  return to.editLocale === from.editLocale ? to : switchStudioLocale(to, from.editLocale);
}

/**
 * What keeps the operator's work safe outside the save: unsaved edits kept in
 * this browser (offered back on the next visit), and edits carried across the
 * reload that fetches a colleague's newer version. It also remembers which
 * saved version the work started from, which the save sends along.
 */
export function useDraftPersistence({
  siteId,
  version,
  draft,
  dirty,
  readOnly,
  setDraft,
}: {
  siteId: string;
  /** The saved version loaded with the page. */
  version: number | null;
  draft: PublicSiteStudioDraft;
  dirty: boolean;
  readOnly: boolean;
  setDraft: SetDraft;
}) {
  // Version this editor last loaded or saved; a save from an older one is refused.
  const versionRef = useRef(version);
  // The saved version this draft started from; a conflict merges against it.
  const baseDraftRef = useRef(draft);
  const [mergedAfterConflict, setMergedAfterConflict] = useState(false);
  const [reloadingWithEdits, setReloadingWithEdits] = useState(false);
  const conflictKey = `${CONFLICT_DRAFT_KEY}:${siteId || "new"}`;
  const localDraftKey = `${LOCAL_DRAFT_KEY}:${siteId || "new"}`;
  const [restorable, setRestorable] = useState<LocalDraft | null>(null);

  useEffect(() => {
    if (reloadingWithEdits) window.location.reload();
  }, [reloadingWithEdits]);

  // Back from "reload and keep my changes": lay them over the colleague's version.
  const conflictMergedRef = useRef(false);
  useEffect(() => {
    const kept = takeConflictDraft(conflictKey);
    if (!kept || readOnly) return;
    conflictMergedRef.current = true;
    setDraft((theirs) => mergeStudioDrafts(kept.base, kept.mine, theirs), { record: false });
    setMergedAfterConflict(true);
    // Once, on the load that follows the reload.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Unsaved work is kept in this browser, so a reload or a closed tab loses
  // nothing; the next visit offers it back.
  useEffect(() => {
    if (readOnly || conflictMergedRef.current) return;
    const stored = readLocalDraft(localDraftKey);
    if (!stored) return;
    if (sameContent(stored.mine, draft)) {
      removeLocalDraft(localDraftKey);
      return;
    }
    setRestorable(stored);
    // Once, when the studio opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    // While the old draft is on offer, the fresh one must not overwrite it.
    if (readOnly || restorable || !dirty) return;
    const timer = window.setTimeout(() => {
      writeLocalDraft(localDraftKey, {
        version: versionRef.current,
        base: baseDraftRef.current,
        mine: draft,
        savedAt: Date.now(),
      });
    }, 800);
    return () => window.clearTimeout(timer);
  }, [draft, dirty, readOnly, restorable, localDraftKey]);

  return {
    versionRef,
    restorable,
    mergedAfterConflict,
    /** True while the page reloads to fetch a colleague's version: no unsaved warning then. */
    reloadingWithEdits,
    restore() {
      const stored = restorable;
      if (!stored) return;
      setRestorable(null);
      // Same version: take it as it was. A colleague saved since: lay it over theirs.
      setDraft((current) =>
        stored.version === version
          ? keepEditLocale(current, stored.mine)
          : mergeStudioDrafts(stored.base, stored.mine, current),
      );
    },
    discard() {
      setRestorable(null);
      removeLocalDraft(localDraftKey);
    },
    /** Reload for the colleague's version, then lay the current edits over it. */
    reloadKeepingEdits() {
      keepConflictDraft(conflictKey, baseDraftRef.current, draft);
      setReloadingWithEdits(true);
    },
    /** The save went through: this is the new starting point. */
    markSaved(saved: PublicSiteStudioDraft, savedVersion: number) {
      removeLocalDraft(localDraftKey);
      baseDraftRef.current = saved;
      setMergedAfterConflict(false);
      versionRef.current = savedVersion;
    },
  };
}

const LOCAL_DRAFT_KEY = "pub-site-local-draft";

/** Unsaved editor work kept in this browser. */
type LocalDraft = {
  /** The saved version the work started from. */
  version: number | null;
  base: PublicSiteStudioDraft;
  mine: PublicSiteStudioDraft;
  savedAt: number;
};

function readLocalDraft(key: string): LocalDraft | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const value = JSON.parse(raw) as LocalDraft;
    return value?.mine && value.base ? value : null;
  } catch {
    return null;
  }
}

function writeLocalDraft(key: string, value: LocalDraft): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full or blocked: the unsaved-changes warning still guards a reload */
  }
}

function removeLocalDraft(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    /* blocked storage */
  }
}

/** Same work, whatever language each was being edited in. */
function sameContent(a: PublicSiteStudioDraft, b: PublicSiteStudioDraft): boolean {
  return JSON.stringify({ ...a, editLocale: "" }) === JSON.stringify({ ...b, editLocale: "" });
}

const CONFLICT_DRAFT_KEY = "pub-site-conflict-draft";

/** Carries the operator's edits across the reload that fetches a colleague's version. */
function keepConflictDraft(
  key: string,
  base: PublicSiteStudioDraft,
  mine: PublicSiteStudioDraft,
): void {
  try {
    sessionStorage.setItem(key, JSON.stringify({ base, mine }));
  } catch {
    /* storage blocked: the reload then shows their version only */
  }
}

function takeConflictDraft(
  key: string,
): { base: PublicSiteStudioDraft; mine: PublicSiteStudioDraft } | null {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    sessionStorage.removeItem(key);
    return JSON.parse(raw) as { base: PublicSiteStudioDraft; mine: PublicSiteStudioDraft };
  } catch {
    return null;
  }
}
