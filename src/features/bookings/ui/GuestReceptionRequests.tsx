import { getLocale, getTranslations } from "next-intl/server";
import type { GuestReceptionRequestSnapshot } from "@/domain/guest-app/reception-request";
import { GuestRequestStatusButtons } from "@/features/guest-requests/ui/GuestRequestStatusButtons";
import { GuestRequestText } from "@/features/guest-requests/ui/GuestRequestText";

type Props = {
  requests: GuestReceptionRequestSnapshot[];
};

function formatSentAt(iso: string, locale: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

/** The stay's requests from the guest app, newest first, each with where reception got. */
export async function GuestReceptionRequests({ requests }: Props) {
  const [t, tStatus, locale] = await Promise.all([
    getTranslations("admin.pages.bookingDetail"),
    getTranslations("admin.pages.guestRequests.status"),
    getLocale(),
  ]);
  if (requests.length === 0) return null;

  return (
    <div className="bd-card bd-card--tight">
      <p className="bd-card__title">{t("guestRequests")}</p>
      <ul className="bd-guest-requests">
        {requests.map((request) => (
          <li key={request.id} className="bd-guest-requests__item">
            <GuestRequestText request={request} />
            <div className="bd-guest-requests__meta">
              <span>
                {formatSentAt(request.createdAt, locale)} · {tStatus(request.status)}
              </span>
              <GuestRequestStatusButtons requestId={request.id} status={request.status} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
