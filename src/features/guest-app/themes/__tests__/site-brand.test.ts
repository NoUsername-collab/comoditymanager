import { describe, expect, it } from "vitest";
import { guestSiteBrand } from "@/features/guest-app/themes/loader";

const site = (chrome: { accentColor?: string | null; fontId?: "theme" | "lora" }) => ({
  themeId: "pearl" as const,
  templateId: "classic" as const,
  hero: {},
  chrome,
});

describe("what the guest app takes from the public site", () => {
  it("is nothing when the site keeps its palette and font", () => {
    expect(guestSiteBrand(site({ accentColor: null, fontId: "theme" }))).toBeNull();
    expect(guestSiteBrand(null)).toBeNull();
  });

  it("is the site's colour with readable text, and the font it picked", () => {
    const brand = guestSiteBrand(site({ accentColor: "#1d4ed8", fontId: "lora" }))!;
    expect(brand.accent).toBe("#1d4ed8");
    expect(brand.accentFg).toBe("#ffffff");
    // Dark enough to read on the light page: links take it too.
    expect(brand.link).toBe("#1d4ed8");
    expect(brand.fontStack).toContain("--font-pub-lora");
  });

  it("keeps a pale colour off the links", () => {
    expect(guestSiteBrand(site({ accentColor: "#fde68a" }))!.link).toBeNull();
  });
});
