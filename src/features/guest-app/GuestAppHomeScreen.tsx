import type { GuestAppResolvedContext } from "@/services/guest-app/resolve-context";
import type { GuestLoyaltySnapshot } from "@/services/guest-app/loyalty";
import {
  countStayNights,
  isGuestDepartureDay,
  resolveGuestStayPhase,
} from "@/domain/guest-app/stay-milestone";
import { guestHomePrimaryAction } from "@/domain/guest-app/home-actions";
import { shownGuestAppFeatures } from "@/features/guest-app/feature-labels";
import { GuestAppQuickActions } from "@/features/guest-app/GuestAppQuickActions";
import { GuestFeatureLink } from "@/features/guest-app/GuestFeatureLink";
import { GuestHomePrimaryCta } from "@/features/guest-app/GuestHomePrimaryCta";
import { GuestInstallHint } from "@/features/guest-app/GuestInstallHint";
import { GuestShareStayButton } from "@/features/guest-app/GuestShareStayButton";
import { GuestStayPhaseBanner } from "@/features/guest-app/GuestStayPhaseBanner";
import { GuestDeparturePanel } from "@/features/guest-app/GuestDeparturePanel";
import { GuestStayHours } from "@/features/guest-app/GuestStayHours";
import { GuestTodayCards } from "@/features/guest-app/GuestTodayCards";
import { GuestWeatherSection } from "@/features/guest-app/GuestWeatherSection";
import { GuestAppEmptyState } from "@/features/guest-app/GuestAppEmptyState";
import { GuestEmptyReceptionAction } from "@/features/guest-app/GuestEmptyReceptionAction";
import { GuestWifiQuickCard } from "@/features/guest-app/GuestWifiQuickCard";
import { GuestLoyaltyCard } from "@/features/guest-app/GuestLoyaltyCard";
import { GuestLoyaltyRemember } from "@/features/guest-app/GuestLoyaltyRemember";
import { formatStayPeriod } from "@/lib/ro-calendar";
import { getTranslations } from "next-intl/server";

type Props = {
  accessCode: string;
  ctx: GuestAppResolvedContext;
  pensionName: string;
  today: string;
  loyalty?: GuestLoyaltySnapshot | null;
};

export async function GuestAppHomeScreen({
  accessCode,
  ctx,
  pensionName,
  today,
  loyalty = null,
}: Props) {
  const t = await getTranslations("guestApp");
  const { booking, locale, hotel, wifi } = ctx;
  const features = shownGuestAppFeatures(ctx);
  const period = formatStayPeriod(booking.checkIn, booking.checkOut, locale, true);
  const wifiFeature = features.find((feature) => feature.id === "wifi");
  const hasWifiCredentials = Boolean(wifi?.networkName || wifi?.password);
  const nights = countStayNights(booking.checkIn, booking.checkOut);
  const phase = resolveGuestStayPhase({
    today,
    checkIn: booking.checkIn,
    checkOut: booking.checkOut,
    checkedInAt: booking.checkedInAt,
  });
  const departure = isGuestDepartureDay({
    today,
    checkOut: booking.checkOut,
    checkedInAt: booking.checkedInAt,
  });
  const showWifiCard =
    Boolean(wifiFeature && wifi && hasWifiCredentials) &&
    !departure &&
    (phase === "checked_in" || today === booking.checkIn);
  // One main action for the moment; the cards below never repeat it, nor the Wi‑Fi card.
  const primaryAction = guestHomePrimaryAction({
    today,
    checkIn: booking.checkIn,
    checkOut: booking.checkOut,
    checkedInAt: booking.checkedInAt,
    features,
    hasWifiCredentials,
    wifiCardShown: showWifiCard,
  });

  return (
    <div className="space-y-6">
      <GuestStayPhaseBanner
        today={today}
        checkIn={booking.checkIn}
        checkOut={booking.checkOut}
        checkedInAt={booking.checkedInAt}
      />

      <section className="guest-app__hero">
        <p className="guest-app__hero__eyebrow">
          {t("home.welcome")}, {booking.guestName}
        </p>
        <h1 className="guest-app__hero__title">{pensionName}</h1>
        <p className="guest-app__hero__dates">{period}</p>
        <p className="guest-app__hero__meta">
          {[t("home.nightsCount", { count: nights }), ...booking.roomLabels].join(" · ")}
        </p>
        <GuestStayHours
          checkIn={ctx.stayHours?.checkIn}
          checkOut={ctx.stayHours?.checkOut}
          className="guest-app__hero__hours"
        />
        {hotel.shortDescription ? (
          <p className="guest-app__hero__desc">{hotel.shortDescription}</p>
        ) : null}
        <GuestAppQuickActions address={hotel.address} />
        <div className="guest-app__hero__actions">
          {primaryAction ? (
            <GuestHomePrimaryCta accessCode={accessCode} action={primaryAction} />
          ) : null}
          <GuestShareStayButton />
        </div>
      </section>

      {departure ? (
        <GuestDeparturePanel
          accessCode={accessCode}
          booking={booking}
          charges={ctx.charges}
          currency={ctx.currency}
          features={features}
          locale={locale}
          checkOutTime={ctx.stayHours?.checkOut}
          feedbackSubmitted={ctx.feedbackSubmitted}
        />
      ) : null}

      {showWifiCard && wifi ? <GuestWifiQuickCard accessCode={accessCode} wifi={wifi} /> : null}

      {departure ? null : (
        <GuestTodayCards
          accessCode={accessCode}
          today={today}
          checkIn={booking.checkIn}
          checkOut={booking.checkOut}
          checkedInAt={booking.checkedInAt}
          features={features}
          hasWifiCredentials={hasWifiCredentials}
          omitFeatureIds={[showWifiCard ? "wifi" : null, primaryAction?.featureId ?? null].filter(
            (id): id is string => Boolean(id),
          )}
        />
      )}

      <section id="features">
        <h2 className="guest-app__section-title mb-3">{t("home.sectionFeatures")}</h2>
        {features.length === 0 ? (
          <GuestAppEmptyState
            title={t("empty.features.title")}
            description={t("empty.features.description")}
            icon="✦"
            action={<GuestEmptyReceptionAction phone={hotel.phone} />}
          />
        ) : (
          <ul className="guest-app__feature-list">
            {features.map((feature) => (
              <li key={feature.id}>
                <GuestFeatureLink accessCode={accessCode} feature={feature} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <GuestWeatherSection />

      {loyalty ? (
        <>
          <GuestLoyaltyRemember reference={loyalty.reference} />
          <GuestLoyaltyCard snapshot={loyalty} pensionName={pensionName} showBookAgain={false} />
        </>
      ) : null}

      <GuestInstallHint />
    </div>
  );
}
