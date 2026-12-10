import { describe, expect, it } from "vitest";
import { parseGuestAppSettingsInput } from "@/domain/settings/schemas/guest-app";
import { parsePublicSiteSettingsInput } from "@/domain/settings/schemas/public-site";
import { parseEmailSettingsPartial } from "@/domain/settings/schemas/email";
import { DEFAULT_GUEST_APP_SETTINGS } from "@/domain/guest-app/defaults";
import { withHttpScheme } from "@/domain/settings/schemas/shared";

const emptyBookingNotice = {
  enabled: true,
  title: {},
  items: [],
  footer: {},
};

describe("settings schemas", () => {
  it("accepts valid guest app settings", () => {
    const result = parseGuestAppSettingsInput(DEFAULT_GUEST_APP_SETTINGS);
    expect(result.ok).toBe(true);
  });

  it("rejects guest app settings with unknown feature id", () => {
    const result = parseGuestAppSettingsInput({
      ...DEFAULT_GUEST_APP_SETTINGS,
      features: [{ id: "bogus", state: "live", sortOrder: 1 }],
    });
    expect(result.ok).toBe(false);
  });

  it("fills loyalty defaults when the field is omitted", () => {
    const withoutLoyalty = { ...DEFAULT_GUEST_APP_SETTINGS };
    delete (withoutLoyalty as { loyalty?: unknown }).loyalty;
    const result = parseGuestAppSettingsInput(withoutLoyalty);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.loyalty.enabled).toBe(false);
      expect(result.data.loyalty.nightsForPerk).toBe(5);
    }
  });

  it("accepts valid public site settings", () => {
    const result = parsePublicSiteSettingsInput({
      templateId: "classic",
      themeId: "noir",
      published: true,
      bookingEnabled: true,
      bookingNavPosition: "nav",
      usePrimaryContact: true,
      primaryLocale: "ro",
      locales: ["ro"],
      hero: {},
      contact: {},
      seo: {},
      bookingNotice: emptyBookingNotice,
      sections: [],
    });
    expect(result.ok).toBe(true);
  });

  it("accepts a main language only among the languages the site is offered in", () => {
    const withLanguages = (primaryLocale: string, locales: string[]) =>
      parsePublicSiteSettingsInput({
        templateId: "classic",
        themeId: "noir",
        published: true,
        bookingEnabled: true,
        bookingNavPosition: "nav",
        usePrimaryContact: true,
        primaryLocale,
        locales,
        hero: {},
        contact: {},
        seo: {},
        bookingNotice: emptyBookingNotice,
        sections: [],
      }).ok;
    expect(withLanguages("en", ["ro", "en"])).toBe(true);
    expect(withLanguages("bg", ["ro", "en"])).toBe(false);
    expect(withLanguages("ro", ["ro", "ro"])).toBe(false);
    expect(withLanguages("ro", [])).toBe(false);
    expect(withLanguages("de", ["de"])).toBe(false);
  });

  it("strips leftover jsonb keys so studio save is not rejected", () => {
    const result = parsePublicSiteSettingsInput({
      templateId: "classic",
      themeId: "noir",
      published: true,
      bookingEnabled: true,
      bookingNavPosition: "nav",
      usePrimaryContact: true,
      primaryLocale: "ro",
      locales: ["ro"],
      hero: { title: { en: "Stay" }, overlay: true },
      contact: { email: null },
      seo: {},
      bookingNotice: emptyBookingNotice,
      chrome: { showContactBar: true, unknown: 1 },
      pages: {},
      sections: [
        {
          sectionType: "intro",
          sortOrder: 10,
          visible: true,
          payload: { title: { en: "About" }, layout: "wide" },
        },
      ],
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.hero).toEqual({ title: { en: "Stay" } });
      expect(result.data.sections[0]?.payload).toEqual({ title: { en: "About" } });
    }
  });

  it("accepts only a section's own kind of items", () => {
    const withBenefits = (items: unknown[]) =>
      parsePublicSiteSettingsInput({
        templateId: "classic",
        themeId: "noir",
        published: true,
        bookingEnabled: true,
        bookingNavPosition: "nav",
        usePrimaryContact: true,
        primaryLocale: "ro",
        locales: ["ro"],
        hero: {},
        contact: {},
        seo: {},
        bookingNotice: emptyBookingNotice,
        sections: [{ sectionType: "benefits", sortOrder: 0, visible: true, payload: { items } }],
      });
    expect(withBenefits([{ icon: "wifi", title: { en: "Wi-Fi" }, text: {} }]).ok).toBe(true);
    expect(withBenefits([{ id: "g1", url: "https://example.com/a.jpg" }]).ok).toBe(false);
  });

  it("rejects javascript: URLs in public site hero", () => {
    const result = parsePublicSiteSettingsInput({
      templateId: "classic",
      themeId: "noir",
      published: true,
      bookingEnabled: true,
      bookingNavPosition: "nav",
      usePrimaryContact: true,
      primaryLocale: "ro",
      locales: ["ro"],
      hero: { ctaPrimaryHref: "javascript:alert(1)" },
      contact: {},
      seo: {},
      bookingNotice: emptyBookingNotice,
      sections: [],
    });
    expect(result.ok).toBe(false);
  });

  it("rejects javascript: contact URLs", () => {
    const result = parsePublicSiteSettingsInput({
      templateId: "classic",
      themeId: "noir",
      published: true,
      bookingEnabled: true,
      bookingNavPosition: "nav",
      usePrimaryContact: true,
      primaryLocale: "ro",
      locales: ["ro"],
      hero: {},
      contact: { facebook: "javascript:alert(1)" },
      seo: {},
      bookingNotice: emptyBookingNotice,
      sections: [],
    });
    expect(result.ok).toBe(false);
  });

  it("rejects invalid email reply_to", () => {
    const result = parseEmailSettingsPartial({
      email_reply_to: "not-an-email",
    });
    expect(result.ok).toBe(false);
  });

  it("normalizes empty email fields to null", () => {
    const result = parseEmailSettingsPartial({
      email_reply_to: "",
      email_from_address: "",
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.email_reply_to).toBeNull();
      expect(result.data.email_from_address).toBeNull();
    }
  });
});

describe("web addresses typed by owners", () => {
  it("adds https:// to an address written without it", () => {
    expect(withHttpScheme("hospira.test.hospira.ro")).toBe("https://hospira.test.hospira.ro");
    expect(withHttpScheme(" www.casa-mea.ro/rezervari ")).toBe("https://www.casa-mea.ro/rezervari");
    expect(withHttpScheme("pensiune.ro:8080?x=1")).toBe("https://pensiune.ro:8080?x=1");
  });

  it("leaves addresses with a scheme, and text that is not an address, as they are", () => {
    expect(withHttpScheme("http://casa.ro")).toBe("http://casa.ro");
    expect(withHttpScheme("javascript:alert(1)")).toBe("javascript:alert(1)");
    expect(withHttpScheme("casa mea")).toBe("casa mea");
    expect(withHttpScheme("")).toBe("");
  });

  it("saves the guest app with a site typed without https, and refuses one that is not an address", () => {
    const settings = (website: string) => ({
      enabled: true,
      usePrimaryContact: true,
      appearance: { logoUrl: null },
      features: [{ id: "wifi", state: "live", sortOrder: 1 }],
      content: { hotel: { website } },
    });
    const ok = parseGuestAppSettingsInput(settings("casa.ro"));
    expect(ok.ok && ok.data.content.hotel?.website).toBe("https://casa.ro");
    const bad = parseGuestAppSettingsInput(settings("javascript:alert(1)"));
    expect(bad.ok).toBe(false);
  });
});
