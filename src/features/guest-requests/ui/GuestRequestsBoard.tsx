"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import type { StaffGuestRequest } from "@/domain/guest-app/reception-request";
import { GuestRequestStatusButtons } from "./GuestRequestStatusButtons";
import { GuestRequestText } from "./GuestRequestText";

/** How often the page asks for new requests while it is in sight. */
const REFRESH_MS = 30_000;

function minutesSince(iso: string, now: number): number {
  return Math.max(0, Math.round((now - new Date(iso).getTime()) / 60_000));
}

function RequestRow({ request, now }: { request: StaffGuestRequest; now: number }) {
  const t = useTranslations("admin.pages.guestRequests");
  const locale = useLocale();
  const minutes = minutesSince(request.createdAt, now);
  const time = new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit" }).format(
    new Date(request.createdAt),
  );
  const rooms = request.roomLabels.join(", ");
  return (
    <li className={`guest-requests__item guest-requests__item--${request.status}`}>
      <div className="guest-requests__who">
        <p className="guest-requests__room">{rooms || t("noRoom")}</p>
        <Link href={`/admin/bookings/${request.bookingId}`} className="guest-requests__guest">
          {request.guestName || t("guestFallback")}
        </Link>
      </div>
      <GuestRequestText request={request} />
      <div className="guest-requests__side">
        <p
          className={
            request.status !== "done" && minutes >= 30
              ? "guest-requests__age guest-requests__age--late"
              : "guest-requests__age"
          }
          title={time}
        >
          {request.status === "done"
            ? t("doneAt", { time })
            : minutes < 1
              ? t("justNow")
              : minutes < 60
                ? t("ago", { minutes })
                : t("agoHours", { hours: Math.floor(minutes / 60) })}
        </p>
        <GuestRequestStatusButtons requestId={request.id} status={request.status} />
      </div>
    </li>
  );
}

export function GuestRequestsBoard({
  requests,
  now,
}: {
  requests: StaffGuestRequest[];
  /** When the page was made, so server and browser show the same ages. */
  now: number;
}) {
  const t = useTranslations("admin.pages.guestRequests");
  const router = useRouter();

  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, REFRESH_MS);
    return () => window.clearInterval(id);
  }, [router]);

  const groups = [
    { key: "pending" as const, items: requests.filter((r) => r.status === "pending") },
    { key: "seen" as const, items: requests.filter((r) => r.status === "seen") },
    { key: "done" as const, items: requests.filter((r) => r.status === "done") },
  ];

  if (requests.length === 0) {
    return <p className="guest-requests__empty">{t("empty")}</p>;
  }

  return (
    <div className="guest-requests">
      {groups.map((group) =>
        group.items.length > 0 ? (
          <section key={group.key} aria-labelledby={`guest-requests-${group.key}`}>
            <h2 id={`guest-requests-${group.key}`} className="guest-requests__group">
              {t(`group.${group.key}`, { count: group.items.length })}
            </h2>
            <ul className="guest-requests__list">
              {group.items.map((request) => (
                <RequestRow key={request.id} request={request} now={now} />
              ))}
            </ul>
          </section>
        ) : null,
      )}
    </div>
  );
}
