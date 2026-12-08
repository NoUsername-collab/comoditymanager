import { describe, expect, it } from "vitest";
import ro from "../../../../../../messages/ro.json";
import en from "../../../../../../messages/en.json";
import bg from "../../../../../../messages/bg.json";
import {
  EDITOR_ACTIONS,
  editorActionStep,
} from "@/features/public-site/editor/model/editor-actions";

const firstPage = {
  sections: [
    { key: "s-gallery", type: "gallery" as const },
    { key: "s-stays", type: "stays" as const },
  ],
  addable: ["reviews" as const],
};

describe("site editor actions", () => {
  it("names each action once", () => {
    const keys = EDITOR_ACTIONS.map((action) => action.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("opens a fixed part on the tab that edits it", () => {
    expect(editorActionStep({ part: "hero" }, firstPage)).toEqual({
      kind: "open",
      tab: "content",
      part: "hero",
    });
    expect(editorActionStep({ part: "contact" }, firstPage)).toEqual({
      kind: "open",
      tab: "settings",
      part: "contact",
    });
    expect(editorActionStep({ part: "design" }, firstPage)?.kind).toBe("open");
  });

  it("opens the page's section of a kind, adds one when allowed, and is hidden otherwise", () => {
    expect(editorActionStep({ section: "gallery" }, firstPage)).toEqual({
      kind: "openSection",
      key: "s-gallery",
    });
    expect(editorActionStep({ section: "reviews" }, firstPage)).toEqual({
      kind: "addSection",
      type: "reviews",
    });
    expect(editorActionStep({ section: "place" }, firstPage)).toBeNull();
  });

  it("starts a new page", () => {
    expect(editorActionStep({ newPage: true }, firstPage)).toEqual({ kind: "newPage" });
  });

  it("has a name and a line for every action in every language", () => {
    for (const messages of [ro, en, bg]) {
      const actions = (
        messages as unknown as {
          admin: { pages: { publicSite: { editor: { actions: Record<string, unknown> } } } };
        }
      ).admin.pages.publicSite.editor.actions;
      expect(actions.title).toEqual(expect.any(String));
      expect(actions.more).toEqual(expect.any(String));
      expect(actions.fewer).toEqual(expect.any(String));
      for (const action of EDITOR_ACTIONS) {
        expect(actions[action.key]).toEqual({
          name: expect.any(String),
          desc: expect.any(String),
        });
      }
    }
  });
});
