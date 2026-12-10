import { getTranslations } from "next-intl/server";
import type { GuestAppFeatureId } from "@/domain/guest-app/types";
import type { GuestAppResolvedContext } from "@/services/guest-app/resolve-context";
import { GuestAppCopyField } from "@/features/guest-app/GuestAppCopyField";
import { GuestAppEmptyState } from "@/features/guest-app/GuestAppEmptyState";
import { GuestEmptyReceptionAction } from "@/features/guest-app/GuestEmptyReceptionAction";
import { GuestGalleryGrid } from "@/features/guest-app/GuestGalleryGrid";
import { GuestGreenStayForm } from "@/features/guest-app/GuestGreenStayForm";
import { GuestListItemsPanel } from "@/features/guest-app/GuestListItemsPanel";
import { GuestMenuPanel } from "@/features/guest-app/GuestMenuPanel";
import { GuestOrdersList } from "@/features/guest-app/GuestOrdersList";
import { GuestOnlineCheckinSection } from "@/features/guest-app/GuestOnlineCheckinSection";
import { GuestPaymentSummary } from "@/features/guest-app/GuestPaymentSummary";
import { GuestReceptionRequestForm } from "@/features/guest-app/GuestReceptionRequestForm";
import { offeredQuickRequests } from "@/domain/guest-app/reception-request";
import { GuestWifiCopyAllButton } from "@/features/guest-app/GuestWifiCopyAllButton";
import { GuestStayHours } from "@/features/guest-app/GuestStayHours";
import { GuestWifiQrCode } from "@/features/guest-app/GuestWifiQrCode";
import { safeExternalHref } from "@/lib/security/html-escape";

type Props = {
  featureId: GuestAppFeatureId;
  accessCode: string;
  today: string;
  ctx: GuestAppResolvedContext;
};

function mapsUrl(address: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
}

export async function GuestAppFeatureScreen({ featureId, accessCode, today, ctx }: Props) {
  const t = await getTranslations("guestApp");
  const receptionPhone = ctx.hotel.phone;

  return (
    <div className="space-y-4">
      {featureId === "hotel_info" ? (
        ctx.hotel.longDescription ||
        ctx.hotel.shortDescription ||
        ctx.hotel.phone ||
        ctx.hotel.email ||
        ctx.hotel.address ||
        ctx.stayHours ? (
          <div className="guest-app__subtle space-y-4 text-sm">
            {(ctx.hotel.longDescription || ctx.hotel.shortDescription) && (
              <p className="leading-relaxed">
                {ctx.hotel.longDescription ?? ctx.hotel.shortDescription}
              </p>
            )}
            <GuestStayHours checkIn={ctx.stayHours?.checkIn} checkOut={ctx.stayHours?.checkOut} />
            <div className="guest-app__contact-grid">
              {ctx.hotel.phone ? (
                <a href={`tel:${ctx.hotel.phone}`} className="guest-app__contact-card">
                  <span className="guest-app__contact-card__icon" aria-hidden>
                    📞
                  </span>
                  <span className="guest-app__contact-card__label">{t("contact.call")}</span>
                  <span className="guest-app__contact-card__value">{ctx.hotel.phone}</span>
                </a>
              ) : null}
              {ctx.hotel.email ? (
                <a href={`mailto:${ctx.hotel.email}`} className="guest-app__contact-card">
                  <span className="guest-app__contact-card__icon" aria-hidden>
                    ✉
                  </span>
                  <span className="guest-app__contact-card__label">{t("contact.email")}</span>
                  <span className="guest-app__contact-card__value">{ctx.hotel.email}</span>
                </a>
              ) : null}
              {ctx.hotel.address ? (
                <a
                  href={mapsUrl(ctx.hotel.address)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="guest-app__contact-card"
                >
                  <span className="guest-app__contact-card__icon" aria-hidden>
                    📍
                  </span>
                  <span className="guest-app__contact-card__label">{t("contact.directions")}</span>
                  <span className="guest-app__contact-card__value">{ctx.hotel.address}</span>
                </a>
              ) : null}
            </div>
            {ctx.hotel.website ? (
              <p>
                <span className="guest-app__muted">{t("feature.website")}: </span>
                <a
                  href={safeExternalHref(ctx.hotel.website)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="guest-app__inline-link"
                >
                  {ctx.hotel.website}
                </a>
              </p>
            ) : null}
          </div>
        ) : (
          <GuestAppEmptyState
            title={t("empty.hotel.title")}
            description={t("empty.hotel.description")}
            icon="🏠"
            action={<GuestEmptyReceptionAction phone={receptionPhone} />}
          />
        )
      ) : null}

      {featureId === "wifi" ? (
        ctx.wifi?.networkName || ctx.wifi?.password ? (
          <div className="space-y-3">
            {ctx.wifi.networkName ? (
              <GuestAppCopyField label={t("feature.wifiNetwork")} value={ctx.wifi.networkName} />
            ) : null}
            {ctx.wifi.password ? (
              <GuestAppCopyField label={t("feature.wifiPassword")} value={ctx.wifi.password} />
            ) : null}
            <GuestWifiCopyAllButton wifi={ctx.wifi} />
            {ctx.wifi.networkName ? (
              <GuestWifiQrCode networkName={ctx.wifi.networkName} password={ctx.wifi.password} />
            ) : null}
            {ctx.wifi.instructions ? (
              <p className="guest-app__muted text-sm">{ctx.wifi.instructions}</p>
            ) : null}
          </div>
        ) : (
          <GuestAppEmptyState
            title={t("empty.wifi.title")}
            description={t("empty.wifi.description")}
            icon="📶"
            action={<GuestEmptyReceptionAction phone={receptionPhone} />}
          />
        )
      ) : null}

      {featureId === "travel_tips" ? (
        ctx.travelTips.length > 0 ? (
          <ul className="guest-app__tip-list">
            {ctx.travelTips.map((tip, index) => (
              <li key={tip} className="guest-app__tip-card">
                <span className="guest-app__tip-card__index" aria-hidden>
                  {index + 1}
                </span>
                <p>{tip}</p>
              </li>
            ))}
          </ul>
        ) : (
          <GuestAppEmptyState
            title={t("empty.tips.title")}
            description={t("empty.tips.description")}
            icon="💡"
            action={<GuestEmptyReceptionAction phone={receptionPhone} />}
          />
        )
      ) : null}

      {featureId === "green_stay" ? (
        <GuestGreenStayForm
          accessCode={accessCode}
          description={ctx.greenStay?.description}
          today={today}
          checkIn={ctx.booking.checkIn}
          checkOut={ctx.booking.checkOut}
          pendingDates={ctx.greenStayPendingDates}
        />
      ) : null}

      {featureId === "gallery" ? (
        ctx.galleryItems.length > 0 ? (
          <GuestGalleryGrid items={ctx.galleryItems} />
        ) : (
          <GuestAppEmptyState
            title={t("empty.gallery.title")}
            description={t("empty.gallery.description")}
            icon="🖼"
            action={<GuestEmptyReceptionAction phone={receptionPhone} />}
          />
        )
      ) : null}

      {featureId === "online_checkin" ? (
        <GuestOnlineCheckinSection
          accessCode={accessCode}
          booking={ctx.booking}
          prefill={ctx.precheckinPrefill}
          alreadySubmitted={ctx.precheckinSubmitted}
        />
      ) : null}

      {featureId === "facilities" ? (
        ctx.facilities.length > 0 ? (
          <GuestListItemsPanel items={ctx.facilities} />
        ) : (
          <GuestAppEmptyState
            title={t("empty.facilities.title")}
            description={t("empty.facilities.description")}
            icon="🏊"
            action={<GuestEmptyReceptionAction phone={receptionPhone} />}
          />
        )
      ) : null}

      {featureId === "dining" ? (
        <div className="space-y-4">
          <GuestOrdersList
            orders={ctx.orders}
            accessCode={accessCode}
            currency={ctx.currency}
            locale={ctx.locale}
          />
          <GuestMenuPanel
            menu={ctx.menu}
            ordering={
              ctx.ordering.enabled
                ? {
                    accessCode,
                    currency: ctx.currency,
                    state: ctx.ordering.open
                      ? "open"
                      : ctx.booking.checkedOutAt
                        ? "ended"
                        : "notYet",
                  }
                : undefined
            }
          />
        </div>
      ) : null}

      {featureId === "services" ? (
        <div className="space-y-4">
          <GuestReceptionRequestForm
            accessCode={accessCode}
            quickKinds={offeredQuickRequests(ctx.settings.content.requests?.kinds)}
            requests={ctx.receptionRequests}
          />
          {ctx.services.length > 0 ? (
            <div className="space-y-3">
              <p className="guest-app__subtle text-sm">{t("feature.servicesNote")}</p>
              <GuestListItemsPanel items={ctx.services} />
            </div>
          ) : null}
        </div>
      ) : null}

      {featureId === "online_payment" ? (
        ctx.booking.totalPrice != null && ctx.booking.totalPrice > 0 ? (
          <GuestPaymentSummary
            booking={ctx.booking}
            charges={ctx.charges}
            currency={ctx.currency}
            locale={ctx.locale}
            phone={receptionPhone}
          />
        ) : (
          <GuestAppEmptyState
            title={t("empty.payment.title")}
            description={t("empty.payment.description")}
            icon="💳"
            action={<GuestEmptyReceptionAction phone={receptionPhone} />}
          />
        )
      ) : null}
    </div>
  );
}
