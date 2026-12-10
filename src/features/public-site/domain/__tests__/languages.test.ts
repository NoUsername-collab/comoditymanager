import { describe, expect, it } from "vitest";
import { buildDefaultPublicSiteConfig } from "@/features/public-site/domain/defaults";
import {
  normalizeSiteLocales,
  siteOffersLocale,
  withMainLanguageFallback,
} from "@/features/public-site/domain/languages";
import {
  seedPublicChromeCopy,
  seedPublicHomeCopy,
  seedPublicPages,
} from "@/features/public-site/domain/seed-copy";
import type { PublicSiteConfig } from "@/features/public-site/domain/types";

function site(overrides: Partial<PublicSiteConfig> = {}): PublicSiteConfig {
  return {
    ...buildDefaultPublicSiteConfig({
      displayName: "Casa",
      checkInTime: "14:00",
      checkOutTime: "11:00",
      copy: seedPublicHomeCopy(),
      chrome: seedPublicChromeCopy(),
      pages: seedPublicPages(),
    }),
    ...overrides,
  };
}

describe("a site's languages as stored", () => {
  it("keeps the main language among the offered ones, in a fixed order", () => {
    expect(normalizeSiteLocales("en", ["bg", "en", "bg", "de"])).toEqual({
      primaryLocale: "en",
      locales: ["en", "bg"],
    });
    expect(normalizeSiteLocales("bg", ["ro"])).toEqual({
      primaryLocale: "bg",
      locales: ["ro", "bg"],
    });
    expect(normalizeSiteLocales(null, null)).toEqual({ primaryLocale: "ro", locales: ["ro"] });
  });

  it("tells which languages visitors can open", () => {
    const config = site({ locales: ["ro", "en"] });
    expect(siteOffersLocale(config, "en")).toBe(true);
    expect(siteOffersLocale(config, "bg")).toBe(false);
  });
});

describe("the site as visitors read it", () => {
  it("shows a text not translated yet in the main language", () => {
    const config = withMainLanguageFallback(
      site({
        primaryLocale: "ro",
        locales: ["ro", "en"],
        hero: { title: { ro: "Casa Ana" }, subtitle: { ro: "La munte", en: "In the mountains" } },
        sections: [
          {
            id: "faq-1",
            sectionType: "faq",
            sortOrder: 0,
            visible: true,
            payload: { items: [{ question: { ro: "Animale?" }, answer: { ro: "Da", en: " " } }] },
          },
        ],
      }),
    );
    expect(config.hero.title).toEqual({ ro: "Casa Ana", en: "Casa Ana" });
    expect(config.hero.subtitle).toEqual({ ro: "La munte", en: "In the mountains" });
    const faq = config.sections[0]!;
    expect(faq.payload).toEqual({
      items: [{ question: { ro: "Animale?", en: "Animale?" }, answer: { ro: "Da", en: "Da" } }],
    });
  });

  it("fills only the languages the site is offered in, and leaves a site in one language alone", () => {
    const offered = withMainLanguageFallback(
      site({ primaryLocale: "en", locales: ["ro", "en"], hero: { title: { en: "House" } } }),
    );
    expect(offered.hero.title).toEqual({ en: "House", ro: "House" });

    const single = site({ locales: ["ro"], hero: { title: { ro: "Casa" } } });
    expect(withMainLanguageFallback(single)).toBe(single);
  });

  it("keeps a text the main language does not have", () => {
    const config = withMainLanguageFallback(
      site({ locales: ["ro", "en", "bg"], hero: { title: { en: "House" } } }),
    );
    expect(config.hero.title).toEqual({ en: "House" });
  });
});
