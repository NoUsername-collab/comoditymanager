import type { GuestSiteBrand } from "@/design/themes/guest-app";
import { publicChromeFontStack } from "@/features/public-site/domain/chrome";
import {
  contrastRatio,
  normalizeBrandColor,
  readableTextOn,
} from "@/features/public-site/domain/brand-color";
import { effectivePublicTemplate } from "@/features/public-site/domain/template";
import { publicThemeBackground } from "@/features/public-site/themes/loader";
import type { PublicSiteConfig } from "@/features/public-site/domain/types";

export {
  guestAppThemeClassName,
  parseGuestAppThemeSource,
  resolveGuestAppThemeId,
  resolveGuestAppThemeStyle,
  type GuestAppAppearanceInput,
  type GuestAppThemeSource,
  type GuestSiteBrand,
} from "@/design/themes/guest-app";

/**
 * The public site's own colour and heading font, so the guest app reads as the
 * same place: the same rules the site applies (a link takes the colour only
 * where it reads on the page, the layout's suggested font when none is picked).
 */
export function guestSiteBrand(
  config: Pick<PublicSiteConfig, "themeId" | "templateId" | "hero" | "chrome"> | null | undefined,
): GuestSiteBrand | null {
  if (!config) return null;
  const accent = normalizeBrandColor(config.chrome.accentColor);
  const fontStack = publicChromeFontStack(config.chrome.fontId, effectivePublicTemplate(config));
  if (!accent && !fontStack) return null;
  const pageBg = normalizeBrandColor(publicThemeBackground(config.themeId)) ?? "#ffffff";
  return {
    accent,
    accentFg: accent ? readableTextOn(accent) : null,
    link: accent && contrastRatio(accent, pageBg) >= 4.5 ? accent : null,
    fontStack,
  };
}
