"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * How much of the site editor shows: "simple" keeps to what a good site needs
 * (the big buttons, the page, photos, colours, contact, booking); "advanced"
 * adds the rest (layouts and fonts, menu and footer, Google, own-page
 * settings, section styles). Remembered in this browser, like the panel theme.
 */
export type EditorMode = "simple" | "advanced";

const STORAGE_KEY = "zalmox-site-editor-mode";
const CHANGE_EVENT = "zalmox-site-editor-mode";
/** The choice made in this tab, for when the browser keeps no storage. */
let chosen: EditorMode | null = null;

function read(): EditorMode {
  if (chosen) return chosen;
  try {
    return localStorage.getItem(STORAGE_KEY) === "advanced" ? "advanced" : "simple";
  } catch {
    return "simple";
  }
}

function subscribe(onChange: () => void): () => void {
  const onStorage = (event: StorageEvent) => {
    // Another tab chose: its stored choice wins over this tab's.
    if (event.key !== STORAGE_KEY) return;
    chosen = null;
    onChange();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

export function useEditorMode(): [EditorMode, (mode: EditorMode) => void] {
  const mode = useSyncExternalStore(subscribe, read, () => "simple" as const);
  const setMode = useCallback((next: EditorMode) => {
    chosen = next;
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* storage refused: the choice lasts until the page closes */
    }
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }, []);
  return [mode, setMode];
}
