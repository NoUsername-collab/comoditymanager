import { describe, expect, it } from "vitest";
import type { PublicSiteConfig } from "@/features/public-site/domain/types";
import {
  applyQuickStart,
  editKeyFromPreviewTarget,
  isFreshPublicSite,
  previewFocusFor,
  quickStartAnswersFrom,
  linkPresetFor,
  publicSiteReadiness,
  studioLocaleProgress,
} from "@/features/public-site/editor/model/editor-model";
import {
  buildPublicSiteStudioDraft,
  mergeStudioToInput,
  patchStudioCopy,
  patchStudioSection,
  type PublicSiteStudioDraft,
} from "@/features/public-site/editor/model/studio-draft";
import { findSectionDraft } from "@/features/public-site/editor/model/section-draft";

/** Show or hide the first section of a type. */
function showSection(draft: PublicSiteStudioDraft, type: "steps" | "intro", visible: boolean) {
  const key = findSectionDraft(draft.sections, type)!.key;
  return patchStudioSection(draft, key, (section) => ({ ...section, visible }));
}

const config: PublicSiteConfig = {
  id: "ps-1",
  version: 3,
  templateId: "classic",
  themeId: "noir",
  published: false,
  bookingEnabled: true,
  bookingNavPosition: "nav",
  usePrimaryContact: true,
  hero: {
    title: { ro: "Casa", en: "House" },
    subtitle: { ro: "Liniște la munte" },
    imageUrl: null,
  },
  contact: { email: null, phone: null },
  seo: {},
  bookingNotice: { enabled: true, title: {}, items: [], footer: {} },
  chrome: {},
  pages: {},
  untranslatedCopy: {},
  primaryLocale: "ro",
  locales: ["ro", "en", "bg"],
  sections: [
    {
      id: "intro-1",
      sectionType: "intro",
      sortOrder: 10,
      visible: true,
      payload: { title: { ro: "Despre" }, lead: { ro: "Text RO" } },
    },
    {
      id: "steps-1",
      sectionType: "steps",
      sortOrder: 20,
      visible: false,
      payload: { title: {}, items: [] },
    },
  ],
  displayName: "Casa Test",
  checkInTime: "14:00",
  checkOutTime: "11:00",
  stayOffers: [],
  place: { address: null, lat: null, lng: null },
  media: [],
  sitePages: [],
};

describe("public site editor model", () => {
  it("maps known hrefs to presets and everything else to custom", () => {
    expect(linkPresetFor("/calendar")).toBe("calendar");
    expect(linkPresetFor(" #public-intro ")).toBe("intro");
    expect(linkPresetFor("https://example.com")).toBe("custom");
  });

  it("always has a gallery to place", () => {
    const draft = buildPublicSiteStudioDraft(config);
    expect(findSectionDraft(draft.sections, "gallery")).toBeDefined();
  });

  it("measures copy per language and ignores hidden sections", () => {
    const draft = buildPublicSiteStudioDraft(config);
    const progress = studioLocaleProgress(draft);
    expect(progress.ro).toBeGreaterThan(progress.en);
    expect(progress.bg).toBe(0);

    const withSteps = showSection(draft, "steps", true);
    expect(studioLocaleProgress(withSteps).ro).toBeLessThan(progress.ro);
  });

  it("lists what is missing before publishing", () => {
    const draft = buildPublicSiteStudioDraft(config);
    const items = publicSiteReadiness(draft, {
      contact: { email: null, phone: null },
      stayOffers: [],
      media: [],
    });
    const byId = Object.fromEntries(items.map((item) => [item.id, item]));
    expect(byId.heroImage).toMatchObject({ done: false, tab: "content" });
    expect(byId.heroTitle?.done).toBe(true);
    expect(byId.contact).toMatchObject({ done: false, tab: "settings" });

    const ready = publicSiteReadiness(patchStudioCopy({ ...draft, heroImageUrl: "x.jpg" }, {}), {
      contact: { email: "a@b.ro", phone: null },
      stayOffers: [],
      media: [],
    });
    expect(ready.find((item) => item.id === "heroImage")?.done).toBe(true);
    expect(ready.find((item) => item.id === "contact")?.done).toBe(true);
  });

  it("flags what loses bookings: a missing top button, a link to a hidden section, no rooms", () => {
    const draft = {
      ...buildPublicSiteStudioDraft(config),
      bookingEnabled: true,
      heroCtaSecondaryHref: "#public-intro",
    };
    const hiddenIntro = showSection(draft, "intro", false);
    // The other languages show the main one's button until translated: only the main one counts.
    const items = publicSiteReadiness(patchStudioCopy(hiddenIntro, { heroCtaPrimary: "" }), {
      contact: { email: "a@b.ro", phone: null },
      stayOffers: [],
      media: [],
    });
    const byId = Object.fromEntries(items.map((item) => [item.id, item.done]));
    expect(byId.heroButton).toBe(false);
    expect(byId.heroLinks).toBe(false);
    expect(byId.rooms).toBe(false);

    const fixed = publicSiteReadiness(
      { ...showSection(draft, "intro", true), bookingEnabled: false },
      { contact: { email: "a@b.ro", phone: null }, stayOffers: [], media: [] },
    );
    const fixedById = Object.fromEntries(fixed.map((item) => [item.id, item.done]));
    expect(fixedById.heroButton).toBe(true);
    expect(fixedById.heroLinks).toBe(true);
    expect(fixedById.rooms).toBe(true);
  });

  it("stops counting a default text once another language says something of its own", () => {
    const stock = { ro: ["Liniște"], en: ["Quiet"], bg: ["Тишина"] };
    let draft = buildPublicSiteStudioDraft(config);
    for (const [locale, text] of Object.entries(stock)) {
      draft = patchStudioCopy(
        { ...draft, editLocale: locale as "ro" | "en" | "bg" },
        { heroSubtitle: text[0] },
      );
    }
    const before = studioLocaleProgress(draft, stock).en;
    draft = patchStudioCopy({ ...draft, editLocale: "ro" }, { heroSubtitle: "Cabană lângă lac" });
    expect(studioLocaleProgress(draft, stock).en).toBeLessThan(before);
  });

  it("asks for a privacy policy before publishing", () => {
    const draft = buildPublicSiteStudioDraft(config);
    const contact = { contact: { email: "a@b.ro", phone: null }, stayOffers: [], media: [] };
    const privacy = (d: PublicSiteStudioDraft) =>
      publicSiteReadiness(d, contact).find((item) => item.id === "privacy");
    expect(privacy(draft)).toMatchObject({ done: false, tab: "settings" });
    expect(privacy(patchStudioCopy(draft, { privacyBody: "Datele voastre…" }))?.done).toBe(true);
  });

  it("checks the gallery only when it is shown", () => {
    const draft = buildPublicSiteStudioDraft(config);
    const contact = { contact: { email: "a@b.ro", phone: null }, stayOffers: [], media: [] };
    const ids = (d: PublicSiteStudioDraft) =>
      publicSiteReadiness(d, contact).map((item) => item.id);
    expect(ids(draft)).not.toContain("gallery");
    const gallery = findSectionDraft(draft.sections, "gallery")!.key;
    const shown = patchStudioSection(draft, gallery, (section) => ({ ...section, visible: true }));
    expect(publicSiteReadiness(shown, contact).find((item) => item.id === "gallery")?.done).toBe(
      false,
    );
  });

  it("points the preview at the opened part, and marks a hidden one", () => {
    const draft = buildPublicSiteStudioDraft(config);
    expect(previewFocusFor("hero", draft)).toEqual({ selector: ".pub-hero", hidden: false });
    // "steps-1" is hidden in the fixture; it is the first steps section.
    expect(previewFocusFor("steps-1", draft)).toEqual({
      selector: '[data-pub-section="steps"][data-pub-nth="0"]',
      sectionIndex: draft.sections.findIndex((section) => section.key === "steps-1"),
      hidden: true,
    });
    expect(previewFocusFor(null, draft)).toBeNull();
  });

  it("sends each unfinished check to the part that fixes it", () => {
    const draft = buildPublicSiteStudioDraft(config);
    const items = publicSiteReadiness(draft, {
      contact: { email: null, phone: null },
      stayOffers: [],
      media: [],
    });
    const part = (id: string) => items.find((item) => item.id === id)?.part;
    expect(part("heroImage")).toBe("hero");
    expect(part("contact")).toBe("contact");
    expect(part("privacy")).toBe("legal");
  });

  it("maps a rendered section back to its editor card", () => {
    const draft = buildPublicSiteStudioDraft(config);
    const rendered = (type: string, nth: number) => {
      const element = {
        closest: (selector: string) =>
          selector === "[data-pub-section]"
            ? { dataset: { pubSection: type, pubNth: String(nth) } }
            : null,
      } as unknown as Element;
      return editKeyFromPreviewTarget(element, draft);
    };
    expect(rendered("intro", 0)).toBe("intro-1");
    expect(rendered("text", 0)).toBeNull();
    expect(rendered("cta", 0)).toBeNull();
  });

  it("applies quick start answers to the current language only", () => {
    const draft = buildPublicSiteStudioDraft(config);
    expect(isFreshPublicSite(draft, 0)).toBe(true);
    const next = applyQuickStart(draft, {
      ...quickStartAnswersFrom(draft, 0),
      heroSubtitle: "Nou",
      heroImageUrl: "hero.jpg",
      // Photos went straight into the library during the quick start.
      photoCount: 3,
      styleId: "seaside",
    });
    expect(next.copies.ro.heroSubtitle).toBe("Nou");
    expect(next.copies.en.heroSubtitle).toBe(draft.copies.en.heroSubtitle);
    expect(findSectionDraft(next.sections, "gallery")!.visible).toBe(true);
    expect(next.templateId).toBe("immersive");
    expect(next.themeId).toBe("mediterranean");
    expect(next.sections[0]?.type).toBe("gallery");
    // Contact belongs to Property identity; the quick start leaves the site's own fields alone.
    expect(next.contactPhone).toBe(draft.contactPhone);
    expect(isFreshPublicSite(next, 3)).toBe(false);
    expect(isFreshPublicSite(draft, 1)).toBe(false);
  });

  it("calls the gallery ready once its albums hold a photo", () => {
    const draft = buildPublicSiteStudioDraft(config);
    const shown = {
      ...draft,
      sections: draft.sections.map((s) => (s.type === "gallery" ? { ...s, visible: true } : s)),
    };
    const photo = { id: "p", url: "u", album: "food", alt: {}, focus: "50% 50%" };
    const check = (media: (typeof photo)[]) =>
      publicSiteReadiness(shown, {
        contact: { email: "a@b.ro", phone: null },
        stayOffers: [],
        media,
      }).find((item) => item.id === "gallery")?.done;
    expect(check([])).toBe(false);
    expect(check([photo])).toBe(true);
  });
});

describe("search text and the main photo's description", () => {
  it("asks for a full sentence under the title in search results", () => {
    const draft = buildPublicSiteStudioDraft(config);
    const short = publicSiteReadiness(
      patchStudioCopy(draft, { seoDescription: "", heroSubtitle: "Ahaha" }),
      {
        contact: { email: null, phone: null },
        stayOffers: [],
        media: [],
      },
    );
    expect(short.find((item) => item.id === "searchText")).toMatchObject({
      done: false,
      optional: true,
      tab: "settings",
      part: "google",
    });
    const full = publicSiteReadiness(
      patchStudioCopy(draft, {
        seoDescription: "Pensiune liniștită la munte, cu mic dejun și vedere spre pădure.",
      }),
      { contact: { email: null, phone: null }, stayOffers: [], media: [] },
    );
    expect(full.find((item) => item.id === "searchText")?.done).toBe(true);
  });

  it("saves what the main photo shows, per language", () => {
    const draft = patchStudioCopy(buildPublicSiteStudioDraft(config), {
      heroImageAlt: "Pensiunea văzută din grădină",
    });
    const input = mergeStudioToInput({ config, draft });
    expect(input.hero.imageAlt?.ro).toBe("Pensiunea văzută din grădină");
  });
});
