import { describe, expect, it } from "vitest";
import { publicSiteSettingsInputSchema } from "@/domain/settings/schemas/public-site";
import {
  EDITOR_PARTS,
  editorPartsIn,
  fieldErrorTarget,
  firstErrorTarget,
  isAdvancedPart,
  tabsWithErrors,
} from "@/features/public-site/editor/model/editor-parts";

describe("site editor parts", () => {
  it("keeps what a good site needs in simple mode", () => {
    for (const key of [
      "hero",
      "design",
      "contact",
      "booking",
      "notice",
      "legal",
      "languages",
    ] as const) {
      expect(isAdvancedPart(key)).toBe(false);
    }
    for (const key of ["menu", "chrome", "google", "pages"] as const) {
      expect(isAdvancedPart(key)).toBe(true);
    }
  });

  it("names each part once", () => {
    const keys = EDITOR_PARTS.map((part) => part.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("gives every saved field a place in the editor", () => {
    const unclaimed = Object.keys(publicSiteSettingsInputSchema.shape).filter(
      (field) => fieldErrorTarget(field) === null,
    );
    expect(unclaimed).toEqual([]);
  });

  it("opens the part whose editor shows the refused field", () => {
    // The paths the editors read with fieldError(…).
    expect(fieldErrorTarget("hero.imageUrl")).toEqual({ tab: "content", part: "hero" });
    expect(fieldErrorTarget("contact.phone")).toEqual({ tab: "settings", part: "contact" });
    expect(fieldErrorTarget("pages.ogImageUrl")).toEqual({ tab: "settings", part: "google" });
    expect(fieldErrorTarget("sitePages.2.slug")).toEqual({ tab: "content" });
  });

  it("takes the most precise field when parts share a prefix", () => {
    expect(fieldErrorTarget("chrome.fontId")?.part).toBe("design");
    expect(fieldErrorTarget("chrome.menu.0.ref")?.part).toBe("menu");
    expect(fieldErrorTarget("chrome.headerSubtitle.ro")?.part).toBe("chrome");
    expect(fieldErrorTarget("pages.privacyBody.ro")?.part).toBe("legal");
    expect(fieldErrorTarget("pages.calendarTitle.en")?.part).toBe("pages");
  });

  it("matches whole names, not their beginnings", () => {
    expect(fieldErrorTarget("heroic")).toBeNull();
    expect(fieldErrorTarget("contactless")).toBeNull();
  });

  it("sends languages to the languages tab", () => {
    expect(fieldErrorTarget("locales")).toEqual({ tab: "translate", part: "languages" });
  });

  it("falls back to the page outline for the first error and marks tabs", () => {
    expect(firstErrorTarget({})).toBeNull();
    expect(firstErrorTarget({ "seo.metaTitle": "x" })).toEqual({
      tab: "settings",
      part: "google",
    });
    expect(firstErrorTarget({ mystery: "x" })).toEqual({ tab: "content" });
    expect([...tabsWithErrors({ "contact.email": "x", "hero.title": "y" })].sort()).toEqual([
      "content",
      "settings",
    ]);
  });

  it("lists a group's parts in row order", () => {
    expect(editorPartsIn("content", "site")).toEqual(["menu", "contactBar", "chrome"]);
    expect(editorPartsIn("settings", "booking")).toEqual(["contact", "booking", "notice"]);
    expect(editorPartsIn("settings", "pages")).toEqual(["legal", "google", "pages"]);
  });
});
