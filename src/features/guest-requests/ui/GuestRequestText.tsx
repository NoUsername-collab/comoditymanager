"use client";

import { useTranslations } from "next-intl";
import {
  GUEST_REQUEST_ICONS,
  type GuestReceptionRequestSnapshot,
} from "@/domain/guest-app/reception-request";

/** What was asked: the kind with its icon, then the guest's own words when there are some. */
export function GuestRequestText({
  request,
}: {
  request: Pick<GuestReceptionRequestSnapshot, "kind" | "message">;
}) {
  const t = useTranslations("admin.pages.guestRequests");
  return (
    <div className="guest-requests__what">
      <p className="guest-requests__kind">
        <span aria-hidden="true">{GUEST_REQUEST_ICONS[request.kind]}</span>{" "}
        {t(`kind.${request.kind}`)}
      </p>
      {request.message ? <p className="guest-requests__message">{request.message}</p> : null}
    </div>
  );
}
