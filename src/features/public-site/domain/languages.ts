import { PUBLIC_LOCALES, type PublicLocale, type PublicSiteConfig } from "./types";

/*
 * A site's languages: the main one the operator writes in, and the ones
 * visitors can pick (the main one always among them).
 */

const KNOWN = new Set<string>(PUBLIC_LOCALES);

function asLocale(raw: unknown): PublicLocale | null {
  return typeof raw === "string" && KNOWN.has(raw) ? (raw as PublicLocale) : null;
}

/** The stored languages made whole: a known main language, inside the list, in PUBLIC_LOCALES order. */
export function normalizeSiteLocales(
  primary: unknown,
  locales: unknown,
): { primaryLocale: PublicLocale; locales: PublicLocale[] } {
  const primaryLocale = asLocale(primary) ?? "ro";
  const listed = new Set<PublicLocale>([primaryLocale]);
  if (Array.isArray(locales)) {
    for (const raw of locales) {
      const locale = asLocale(raw);
      if (locale) listed.add(locale);
    }
  }
  return { primaryLocale, locales: PUBLIC_LOCALES.filter((locale) => listed.has(locale)) };
}

/** Whether visitors can read the site in `locale`. */
export function siteOffersLocale(
  config: Pick<PublicSiteConfig, "locales">,
  locale: string,
): boolean {
  return (config.locales as readonly string[]).includes(locale);
}

/** A per-language text: an object whose keys are languages and whose values are strings. */
function isLocalizedText(value: object): value is Partial<Record<PublicLocale, string>> {
  const keys = Object.keys(value);
  return (
    keys.length > 0 &&
    keys.every(
      (key) => KNOWN.has(key) && typeof (value as Record<string, unknown>)[key] === "string",
    )
  );
}

function fillTexts<T>(value: T, primary: PublicLocale, offered: PublicLocale[]): T {
  if (Array.isArray(value)) return value.map((item) => fillTexts(item, primary, offered)) as T;
  if (!value || typeof value !== "object") return value;
  if (isLocalizedText(value)) {
    const main = value[primary]?.trim();
    if (!main) return value;
    const next = { ...value };
    for (const locale of offered) {
      if (!next[locale]?.trim()) next[locale] = main;
    }
    return next as T;
  }
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [key, fillTexts(item, primary, offered)]),
  ) as T;
}

/**
 * The site as visitors read it: every text not written yet in an offered
 * language shows in the main language, the same rule for every field, so no
 * part of a page goes missing while a translation is under way.
 */
export function withMainLanguageFallback<
  T extends Pick<
    PublicSiteConfig,
    | "primaryLocale"
    | "locales"
    | "hero"
    | "seo"
    | "bookingNotice"
    | "chrome"
    | "pages"
    | "sections"
    | "sitePages"
    | "media"
    | "stayOffers"
  >,
>(config: T): T {
  const { primaryLocale: primary, locales } = config;
  const offered = locales.filter((locale) => locale !== primary);
  if (offered.length === 0) return config;
  const fill = <V>(value: V) => fillTexts(value, primary, offered);
  return {
    ...config,
    hero: fill(config.hero),
    seo: fill(config.seo),
    bookingNotice: fill(config.bookingNotice),
    chrome: fill(config.chrome),
    pages: fill(config.pages),
    sections: fill(config.sections),
    sitePages: fill(config.sitePages),
    media: fill(config.media),
    stayOffers: fill(config.stayOffers),
  };
}
