import { describe, expect, it } from "vitest";
import {
  guestAppThemeClassName,
  parseGuestAppThemeSource,
  resolveGuestAppThemeId,
  resolveGuestAppThemeStyle,
} from "../guest-app";
import { DESIGN_THEME_IDS, getDesignTheme } from "../catalog";
import { publicColorScheme } from "../public";

describe("resolveGuestAppThemeId", () => {
  it("inherits public site theme by default", () => {
    expect(resolveGuestAppThemeId({}, "alpine")).toBe("alpine");
    expect(resolveGuestAppThemeId({ themeId: "inherit" }, "mediterranean")).toBe("mediterranean");
  });

  it("uses explicit family when set", () => {
    expect(resolveGuestAppThemeId({ themeId: "noir" }, "alpine")).toBe("noir");
  });

  it("custom uses public family as base", () => {
    expect(resolveGuestAppThemeId({ themeId: "custom" }, "alpine")).toBe("alpine");
  });

  it("migrates legacy keys", () => {
    expect(resolveGuestAppThemeId({ themeId: "default" }, "noir")).toBe("noir");
  });
});

describe("resolveGuestAppThemeStyle", () => {
  it("maps catalog tokens to guest CSS vars", () => {
    const style = resolveGuestAppThemeStyle({ themeId: "noir" }, "noir");
    expect(style["--guest-bg"]).toBe("#07060a");
    expect(style["--guest-primary"]).toBe("#d6b55a");
    expect(style.backgroundColor).toBe("#07060a");
  });

  it("applies custom colors on top of inherited family", () => {
    const style = resolveGuestAppThemeStyle(
      {
        themeId: "custom",
        primaryColor: "#ff0000",
        accentColor: "#00ff00",
      },
      "noir",
    );
    expect(style["--guest-primary"]).toBe("#ff0000");
    expect(style["--guest-accent"]).toBe("#00ff00");
    expect(style["--guest-bg"]).toBe("#07060a");
  });
});

describe("guestAppThemeClassName", () => {
  it("includes family and source modifiers", () => {
    expect(guestAppThemeClassName({ themeId: "inherit" }, "alpine")).toContain(
      "guest-app--theme-alpine",
    );
    expect(guestAppThemeClassName({ themeId: "inherit" }, "alpine")).toContain(
      "guest-app--inherits-public",
    );
    expect(guestAppThemeClassName({ themeId: "custom" }, "noir")).toContain(
      "guest-app--custom-colors",
    );
  });
});

describe("parseGuestAppThemeSource", () => {
  it("parses known sources", () => {
    expect(parseGuestAppThemeSource("inherit")).toBe("inherit");
    expect(parseGuestAppThemeSource("custom")).toBe("custom");
    expect(parseGuestAppThemeSource("alpine")).toBe("alpine");
    expect(parseGuestAppThemeSource("default")).toBe("noir");
  });
});

describe("guest danger colours", () => {
  it("use dark red text on light palettes and pale red on dark ones", () => {
    for (const id of DESIGN_THEME_IDS) {
      const style = resolveGuestAppThemeStyle({ themeId: id }, id);
      const scheme = publicColorScheme(getDesignTheme(id).public.bg);
      expect(style["--guest-danger-fg"], id).toBe(scheme === "light" ? "#991b1b" : "#fecaca");
    }
  });
});

describe("the public site's own colour and font", () => {
  const brand = { accent: "#7c2d12", accentFg: "#ffffff", link: null, fontStack: "Lora, serif" };

  it("follow the site when the guest app inherits it", () => {
    const style = resolveGuestAppThemeStyle({ themeId: "inherit" }, "pearl", brand);
    expect(style["--guest-primary"]).toBe("#7c2d12");
    expect(style["--guest-primary-fg"]).toBe("#ffffff");
    expect(style["--guest-focus-ring"]).toBe("#7c2d12");
    // A colour that does not read as text keeps the palette's link colour.
    expect(style["--guest-accent"]).toBe(getDesignTheme("pearl").public.link);
    expect(style["--guest-font-display"]).toBe("Lora, serif");
  });

  it("give way to the guest app's own colours, but the font stays the site's", () => {
    const style = resolveGuestAppThemeStyle(
      { themeId: "custom", primaryColor: "#123456" },
      "pearl",
      brand,
    );
    expect(style["--guest-primary"]).toBe("#123456");
    expect(style["--guest-font-display"]).toBe("Lora, serif");
    expect(
      resolveGuestAppThemeStyle({ themeId: "alpine" }, "pearl", brand)["--guest-primary"],
    ).toBe(getDesignTheme("alpine").public.accent);
  });

  it("leave the palette alone without a site brand", () => {
    const style = resolveGuestAppThemeStyle({ themeId: "inherit" }, "noir");
    expect(style["--guest-primary"]).toBe(getDesignTheme("noir").public.accent);
    expect(style["--guest-font-display"]).toBeUndefined();
  });
});
