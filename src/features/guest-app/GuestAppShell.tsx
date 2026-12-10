import type { GuestSiteBrand } from "@/features/guest-app/themes/loader";
import type { ReactNode } from "react";
import type { GuestAppAppearance, GuestAppFeatureDef } from "@/domain/guest-app/types";
import {
  guestAppThemeClassName,
  resolveGuestAppThemeStyle,
} from "@/features/guest-app/themes/loader";
import { GuestAppBottomNav } from "./GuestAppBottomNav";
import { GuestAppHashScroll } from "./GuestAppHashScroll";
import { GuestAppHeader } from "./GuestAppHeader";
import { GuestAppOfflineBanner } from "./GuestAppOfflineBanner";
import { GuestAppToastProvider } from "./GuestAppToast";
import { GuestReceptionFab } from "./GuestReceptionFab";

type Props = {
  appearance: GuestAppAppearance;
  publicThemeId: string;
  /** The site's own colour and heading font. */
  siteBrand?: GuestSiteBrand | null;
  pensionName: string;
  children: ReactNode;
  accessCode?: string;
  homeHref?: string;
  headerEyebrow?: string;
  features?: GuestAppFeatureDef[];
  showNavigation?: boolean;
  receptionPhone?: string | null;
};

export function GuestAppShell({
  accessCode = "",
  homeHref,
  headerEyebrow,
  appearance,
  publicThemeId,
  siteBrand,
  pensionName,
  features = [],
  showNavigation = true,
  receptionPhone,
  children,
}: Props) {
  const style = resolveGuestAppThemeStyle(appearance, publicThemeId, siteBrand);
  const className = guestAppThemeClassName(appearance, publicThemeId);
  const withNav = showNavigation && accessCode;

  return (
    <GuestAppToastProvider>
      <div
        className={[
          className,
          withNav ? "guest-app--with-nav min-h-[100dvh]" : "min-h-[100dvh]",
          receptionPhone?.trim() ? "guest-app--with-fab" : "",
        ]
          .filter(Boolean)
          .join(" ")}
        style={style}
      >
        <GuestAppOfflineBanner />
        <GuestAppHashScroll />
        <GuestAppHeader
          accessCode={accessCode}
          homeHref={homeHref}
          eyebrow={headerEyebrow}
          pensionName={pensionName}
          appearance={appearance}
        />
        <main className="guest-app__main mx-auto max-w-lg px-4 py-6">{children}</main>
        {withNav ? <GuestAppBottomNav accessCode={accessCode} features={features} /> : null}
        {receptionPhone?.trim() ? <GuestReceptionFab phone={receptionPhone} /> : null}
      </div>
    </GuestAppToastProvider>
  );
}
