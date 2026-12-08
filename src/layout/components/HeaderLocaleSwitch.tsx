"use client";

import { LanguageSwitcher } from "@/components/public/LanguageSwitcher";

type HeaderLocaleSlot = "nav" | "drawer";

/**
 * One LanguageSwitcher per slot; CSS hides nav vs drawer by data-layout-chrome
 * (boot script sets chrome before paint — no client branch / hydration mismatch).
 */
export function HeaderLocaleSwitch({
  slot,
  suppressHydrationWarning,
  locales,
}: {
  slot: HeaderLocaleSlot;
  suppressHydrationWarning?: boolean;
  /** The languages offered, when fewer than the app's; one hides the switch. */
  locales?: readonly string[];
}) {
  if (locales && locales.length < 2) return null;
  return (
    <div
      className={[
        "header-locale-switch",
        slot === "nav" ? "header-locale-switch--nav" : "header-locale-switch--drawer",
      ].join(" ")}
      suppressHydrationWarning={suppressHydrationWarning}
    >
      <LanguageSwitcher variant={slot === "drawer" ? "inline" : "dropdown"} locales={locales} />
    </div>
  );
}
