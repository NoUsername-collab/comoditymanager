import type { CSSProperties } from "react";
import { getDesignTheme, migrateDesignThemeId } from "./catalog";
import { publicColorScheme } from "./public";
import type { DesignThemeId } from "./types";

/** How guest app picks its design family. */
export type GuestAppThemeSource = DesignThemeId | "inherit" | "custom";

export type GuestAppAppearanceInput = {
  themeId?: GuestAppThemeSource | string | null;
  primaryColor?: string | null;
  accentColor?: string | null;
  logoUrl?: string | null;
};

/**
 * What the guest app takes from the property's public site besides its
 * palette: the operator's own colour (with the text that reads on it, and as a
 * link colour only where it reads on the page) and the heading font.
 */
export type GuestSiteBrand = {
  accent: string | null;
  accentFg: string | null;
  link: string | null;
  fontStack: string | null;
};

export function parseGuestAppThemeSource(raw: unknown): GuestAppThemeSource | undefined {
  if (raw === "inherit" || raw === "custom") return raw;
  if (typeof raw !== "string" || !raw.trim()) return undefined;
  const migrated = migrateDesignThemeId(raw);
  if (migrated === raw || raw === "default") return migrated;
  if (
    raw === "noir" ||
    raw === "alpine" ||
    raw === "mediterranean" ||
    raw === "pearl" ||
    raw === "slate" ||
    raw === "forest"
  ) {
    return raw as DesignThemeId;
  }
  return undefined;
}

/** Resolved catalog family — never `inherit` / `custom`. */
export function resolveGuestAppThemeId(
  appearance: GuestAppAppearanceInput,
  publicThemeId: DesignThemeId | string,
): DesignThemeId {
  const source = parseGuestAppThemeSource(appearance.themeId) ?? "inherit";
  if (source === "inherit" || source === "custom") {
    return migrateDesignThemeId(publicThemeId);
  }
  return migrateDesignThemeId(source);
}

export function resolveGuestAppThemeStyle(
  appearance: GuestAppAppearanceInput,
  publicThemeId: DesignThemeId | string,
  site?: GuestSiteBrand | null,
): CSSProperties & Record<string, string> {
  const themeId = resolveGuestAppThemeId(appearance, publicThemeId);
  const t = getDesignTheme(themeId).public;
  const source = parseGuestAppThemeSource(appearance.themeId) ?? "inherit";
  // Following the site means its own colour too, not only its palette.
  const siteAccent = source === "inherit" && site?.accent ? site : null;

  const primary =
    source === "custom" && appearance.primaryColor
      ? appearance.primaryColor
      : (siteAccent?.accent ?? t.accent);
  const primaryFg = siteAccent?.accentFg ?? t.accentFg;
  const accent =
    source === "custom" && appearance.accentColor
      ? appearance.accentColor
      : (siteAccent?.link ?? t.link);

  // Pale red text on a dark red tint reads on dark palettes only; light ones need dark red on a pale tint.
  const danger =
    publicColorScheme(t.bg) === "light"
      ? {
          border: "color-mix(in srgb, #dc2626 35%, transparent)",
          bg: `color-mix(in srgb, #dc2626 8%, ${t.card})`,
          fg: "#991b1b",
        }
      : {
          border: "color-mix(in srgb, #ef4444 30%, transparent)",
          bg: `color-mix(in srgb, #7f1d1d 40%, ${t.card})`,
          fg: "#fecaca",
        };

  const vars: Record<string, string> = {
    "--guest-bg": t.bg,
    "--guest-fg": t.fg,
    "--guest-muted": t.muted,
    "--guest-primary": primary,
    "--guest-accent": accent,
    "--guest-primary-fg": primaryFg,
    "--guest-card": t.card,
    "--guest-card-elevated": t.cardElevated,
    "--guest-border": t.border,
    "--guest-header-bg": t.headerBg,
    "--guest-focus-ring": siteAccent?.accent ?? t.focusRing,
    "--guest-success": accent,
    "--guest-success-muted": `color-mix(in srgb, ${accent} 18%, ${t.card})`,
    "--guest-success-border": `color-mix(in srgb, ${accent} 55%, transparent)`,
    "--guest-warn-bg": `color-mix(in srgb, ${primary} 12%, ${t.card})`,
    "--guest-warn-border": `color-mix(in srgb, ${primary} 35%, transparent)`,
    "--guest-warn-fg": t.fg,
    "--guest-warn-muted": t.muted,
    "--guest-danger-border": danger.border,
    "--guest-danger-bg": danger.bg,
    "--guest-danger-fg": danger.fg,
    "--guest-app-primary": primary,
    "--guest-app-accent": accent,
  };
  // The site's heading font, whatever the colours follow.
  if (site?.fontStack) vars["--guest-font-display"] = site.fontStack;

  return {
    ...vars,
    backgroundColor: t.bg,
    color: t.fg,
  } as CSSProperties & Record<string, string>;
}

export function guestAppThemeClassName(
  appearance: GuestAppAppearanceInput,
  publicThemeId: DesignThemeId | string,
): string {
  const themeId = resolveGuestAppThemeId(appearance, publicThemeId);
  const source = parseGuestAppThemeSource(appearance.themeId) ?? "inherit";
  return [
    "guest-app",
    `guest-app--theme-${themeId}`,
    source === "custom" && "guest-app--custom-colors",
    source === "inherit" && "guest-app--inherits-public",
  ]
    .filter(Boolean)
    .join(" ");
}
