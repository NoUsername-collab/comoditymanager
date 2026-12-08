import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { GuestAccessGate } from "@/features/guest-app/GuestAccessGate";
import { GuestAppShell } from "@/features/guest-app/GuestAppShell";
import { guestSiteBrand, resolveGuestAppThemeStyle } from "@/features/guest-app/themes/loader";
import { DEFAULT_GUEST_APP_SETTINGS } from "@/domain/guest-app/defaults";
import { localeRedirect as redirect } from "@/i18n/server-redirect";
import { guestLoyaltyHref } from "@/domain/guest-app/loyalty";
import { loadGuestStayLayout, loadGuestStayMetadata } from "@/features/guest-app/loaders";

export async function generateMetadata(): Promise<Metadata> {
  const [{ pensionSettings, guestSettings, publicConfig }, t] = await Promise.all([
    loadGuestStayMetadata(),
    getTranslations("guestApp.meta"),
  ]);
  const pensionName = pensionSettings?.display_name ?? t("fallbackName");
  const appearance = guestSettings?.appearance ?? DEFAULT_GUEST_APP_SETTINGS.appearance;
  const publicThemeId = publicConfig?.themeId ?? "noir";
  const siteBrand = guestSiteBrand(publicConfig);
  const themeStyle = resolveGuestAppThemeStyle(appearance, publicThemeId, siteBrand);
  const themeColor = themeStyle["--guest-primary"] ?? themeStyle.backgroundColor ?? "#0f0e14";
  const logoUrl = appearance.logoUrl?.trim();

  return {
    title: t("title", { name: pensionName }),
    description: t("description", { name: pensionName }),
    themeColor,
    appleWebApp: {
      capable: true,
      title: pensionName,
      statusBarStyle: "default",
    },
    ...(logoUrl
      ? {
          icons: {
            apple: [{ url: logoUrl }],
          },
        }
      : {}),
  };
}

export default async function GuestStayLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const {
    publicConfig,
    session,
    pensionName,
    publicThemeId,
    siteBrand,
    shellAppearance,
    receptionPhone,
    loyaltyRedirectRef,
    features,
  } = await loadGuestStayLayout(code, await getLocale());

  if (loyaltyRedirectRef) {
    await redirect(guestLoyaltyHref(loyaltyRedirectRef));
  }

  if (!session.ok) {
    return (
      <GuestAccessGate
        accessCode={code}
        pensionName={pensionName}
        appearance={shellAppearance}
        publicThemeId={publicThemeId}
        siteBrand={siteBrand}
        reason={session.reason}
        schedule={"schedule" in session ? session.schedule : undefined}
        receptionPhone={receptionPhone}
      />
    );
  }

  const sessionReceptionPhone =
    session.settings.content.hotel?.phone?.trim() || publicConfig?.contact.phone?.trim() || null;

  return (
    <GuestAppShell
      accessCode={session.accessCode}
      appearance={session.settings.appearance}
      publicThemeId={publicThemeId}
      siteBrand={siteBrand}
      pensionName={pensionName}
      features={features}
      receptionPhone={sessionReceptionPhone}
    >
      {children}
    </GuestAppShell>
  );
}
