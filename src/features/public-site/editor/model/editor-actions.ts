import type { PublicSectionType } from "@/features/public-site/domain/types";
import { SECTION_KINDS } from "@/features/public-site/sections/kinds";
import { sectionKindLimit } from "@/features/public-site/editor/model/section-draft";
import type { PublicSiteEditorTab } from "@/features/public-site/editor/model/editor-model";
import {
  editorPartTab,
  type EditorPartKey,
} from "@/features/public-site/editor/model/editor-parts";

/**
 * The "What do you want to do?" buttons: the editor's jobs said the way an
 * owner thinks of them ("change the big photo", "show the rooms"), each one
 * leading to the place in the editor that does it. A job names a fixed part
 * (`editor-parts.ts`), a homepage section kind, or a new page; it never edits
 * anything by itself.
 */
export type EditorActionTarget =
  { part: EditorPartKey } | { section: PublicSectionType } | { newPage: true };

type EditorActionSpec = {
  key: string;
  target: EditorActionTarget;
  /** Shown before "More"; the rest wait behind it. */
  primary?: boolean;
};

export const EDITOR_ACTIONS = [
  { key: "photo", target: { part: "hero" }, primary: true },
  { key: "photos", target: { section: "gallery" }, primary: true },
  { key: "rooms", target: { section: "stays" }, primary: true },
  { key: "contact", target: { part: "contact" }, primary: true },
  { key: "look", target: { part: "design" }, primary: true },
  { key: "booking", target: { part: "booking" }, primary: true },
  { key: "notice", target: { part: "notice" } },
  { key: "map", target: { section: "place" } },
  { key: "reviews", target: { section: "reviews" } },
  { key: "menu", target: { part: "menu" } },
  { key: "google", target: { part: "google" } },
  { key: "languages", target: { part: "languages" } },
  { key: "newPage", target: { newPage: true } },
] as const satisfies readonly EditorActionSpec[];

export type EditorAction = (typeof EDITOR_ACTIONS)[number];
export type EditorActionKey = EditorAction["key"];

/** What pressing a button does, given the first page as it stands. */
export type EditorActionStep =
  | { kind: "open"; tab: PublicSiteEditorTab; part: EditorPartKey }
  | { kind: "openSection"; key: string }
  | { kind: "addSection"; type: PublicSectionType }
  | { kind: "newPage" };

/**
 * Where a button leads. A section kind opens the first page's section of that
 * kind, or adds one when the page may take it; null when it can do neither,
 * and the button is not shown.
 */
export function editorActionStep(
  target: EditorActionTarget,
  page: {
    sections: readonly { key: string; type: PublicSectionType }[];
    /** Kinds the first page may still take. */
    addable: readonly PublicSectionType[];
  },
): EditorActionStep | null {
  if ("part" in target) {
    return { kind: "open", tab: editorPartTab(target.part), part: target.part };
  }
  if ("newPage" in target) return { kind: "newPage" };
  const existing = page.sections.find((section) => section.type === target.section);
  if (existing) return { kind: "openSection", key: existing.key };
  return page.addable.includes(target.section)
    ? { kind: "addSection", type: target.section }
    : null;
}

/** Kinds a page may still take, below their limit (an own page takes any kind). */
export function addableSectionKinds(
  sections: readonly { type: PublicSectionType }[],
  ownPage = false,
): PublicSectionType[] {
  return (Object.keys(SECTION_KINDS) as PublicSectionType[]).filter(
    (type) =>
      sections.filter((section) => section.type === type).length < sectionKindLimit(type, ownPage),
  );
}

export type EditorActionChoice = { key: EditorActionKey; primary: boolean; step: EditorActionStep };

/** The buttons the first page offers as it stands, in list order; those that can do nothing left out. */
export function firstPageActions(
  sections: readonly { key: string; type: PublicSectionType }[],
): EditorActionChoice[] {
  const page = { sections, addable: addableSectionKinds(sections) };
  return EDITOR_ACTIONS.flatMap((action) => {
    const step = editorActionStep(action.target, page);
    return step ? [{ key: action.key, primary: "primary" in action, step }] : [];
  });
}
