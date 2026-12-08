import type { PublicSiteEditorTab } from "@/features/public-site/editor/model/editor-model";

/**
 * The fixed parts of the site editor: where each one sits (tab and group, in
 * row order) and which saved fields it edits. The panels draw their rows from
 * here, and a field the server refuses opens the part that edits it. Homepage
 * sections are not listed: they come from `sections/kinds.ts` and live in the
 * page outline.
 */
type EditorPartSpec = {
  key: string;
  tab: PublicSiteEditorTab;
  /** Outline group on its tab; parts of one group show in this file's order. */
  group: string;
  /**
   * Saved fields this part edits, as the server names them (`contact`,
   * `chrome.fontId`). A field error goes to the part with the longest match.
   */
  fields: readonly string[];
  /**
   * Listed only in the editor's advanced mode. Still opens from a button, the
   * publish checklist or a refused field in simple mode.
   */
  advanced?: true;
};

export const EDITOR_PARTS = [
  // The page tab: the top of the first page, then what every page shares.
  { key: "hero", tab: "content", group: "page", fields: ["hero"] },
  { key: "menu", tab: "content", group: "site", fields: ["chrome.menu"], advanced: true },
  {
    key: "contactBar",
    tab: "content",
    group: "site",
    fields: ["chrome.showContactBar"],
    advanced: true,
  },
  { key: "chrome", tab: "content", group: "site", fields: ["chrome"], advanced: true },

  {
    key: "design",
    tab: "design",
    group: "design",
    fields: ["templateId", "themeId", "chrome.fontId", "chrome.accentColor"],
  },

  // The settings tab.
  { key: "contact", tab: "settings", group: "booking", fields: ["contact", "usePrimaryContact"] },
  {
    key: "booking",
    tab: "settings",
    group: "booking",
    fields: ["bookingEnabled", "bookingNavPosition"],
  },
  { key: "notice", tab: "settings", group: "booking", fields: ["bookingNotice"] },
  {
    key: "legal",
    tab: "settings",
    group: "pages",
    fields: [
      "pages.privacyTitle",
      "pages.privacyLead",
      "pages.privacyBody",
      "pages.termsTitle",
      "pages.termsLead",
      "pages.termsBody",
    ],
  },
  {
    key: "google",
    tab: "settings",
    group: "pages",
    fields: ["seo", "pages.ogImageUrl"],
    advanced: true,
  },
  { key: "pages", tab: "settings", group: "pages", fields: ["pages"], advanced: true },

  {
    key: "languages",
    tab: "translate",
    group: "languages",
    fields: ["locales", "primaryLocale", "untranslatedCopy"],
  },
] as const satisfies readonly EditorPartSpec[];

type EditorPart = (typeof EDITOR_PARTS)[number];
export type EditorPartKey = EditorPart["key"];

/** Keys of the parts in one group of a tab, in row order. */
export type EditorPartKeyIn<Tab extends PublicSiteEditorTab, Group extends string> = Extract<
  EditorPart,
  { tab: Tab; group: Group }
>["key"];

export function editorPartsIn<Tab extends PublicSiteEditorTab, Group extends string>(
  tab: Tab,
  group: Group,
): EditorPartKeyIn<Tab, Group>[] {
  return EDITOR_PARTS.filter((part) => part.tab === tab && part.group === group).map(
    (part) => part.key as EditorPartKeyIn<Tab, Group>,
  );
}

/** Whether a part is listed only in the editor's advanced mode. */
export function isAdvancedPart(key: EditorPartKey): boolean {
  return EDITOR_PARTS.some((part) => part.key === key && "advanced" in part);
}

export function isEditorPartKey(key: string): key is EditorPartKey {
  return EDITOR_PARTS.some((part) => part.key === key);
}

export function editorPartTab(key: EditorPartKey): PublicSiteEditorTab {
  return EDITOR_PARTS.find((part) => part.key === key)!.tab;
}

/**
 * Saved fields edited in the page outline rather than in a fixed part: the
 * sections of the first page and the own pages with theirs. `published` is
 * the switch beside Save, shown from every tab.
 */
const OUTLINE_FIELDS = ["sections", "sitePages", "published"] as const;

/** Where a field the server refused is edited. */
export type FieldErrorTarget = { tab: PublicSiteEditorTab; part?: EditorPartKey };

/** `chrome.fontId` matches `chrome.fontId` and `chrome.fontId.x`, not `chrome.fontIdX`. */
function matches(path: string, field: string): boolean {
  return path === field || path.startsWith(`${field}.`);
}

/**
 * Where a server field error path (`hero.title`, `sections.3.payload.title`) is
 * edited, or null when no part claims it.
 */
export function fieldErrorTarget(path: string): FieldErrorTarget | null {
  let best: { part: EditorPart; length: number } | null = null;
  for (const part of EDITOR_PARTS) {
    for (const field of part.fields) {
      if (matches(path, field) && field.length > (best?.length ?? -1)) {
        best = { part, length: field.length };
      }
    }
  }
  if (best) return { tab: best.part.tab, part: best.part.key };
  if (OUTLINE_FIELDS.some((field) => matches(path, field))) return { tab: "content" };
  return null;
}

/** The first refused field's place; anything unclaimed opens the page outline. */
export function firstErrorTarget(fieldErrors: Record<string, string>): FieldErrorTarget | null {
  const first = Object.keys(fieldErrors)[0];
  if (first === undefined) return null;
  return fieldErrorTarget(first) ?? { tab: "content" };
}

/** Tabs holding at least one refused field, for the marks on the tab bar. */
export function tabsWithErrors(fieldErrors: Record<string, string>): Set<PublicSiteEditorTab> {
  return new Set(Object.keys(fieldErrors).map((path) => fieldErrorTarget(path)?.tab ?? "content"));
}
