"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import type { GuestReceptionRequestStatus } from "@/domain/guest-app/reception-request";
import { setGuestRequestStatusAction } from "@/features/guest-requests/actions";

/** Take a request, mark it done, or reopen it; the page refreshes after. */
export function GuestRequestStatusButtons({
  requestId,
  status,
}: {
  requestId: string;
  status: GuestReceptionRequestStatus;
}) {
  const t = useTranslations("admin.pages.guestRequests");
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function move(next: GuestReceptionRequestStatus) {
    setError(null);
    startTransition(async () => {
      const result = await setGuestRequestStatusAction(requestId, next);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="guest-requests__actions">
      {status === "pending" ? (
        <button
          type="button"
          className="bd-ops__btn bd-ops__btn--ghost"
          disabled={pending}
          onClick={() => move("seen")}
        >
          {t("take")}
        </button>
      ) : null}
      {status !== "done" ? (
        <button
          type="button"
          className="bd-ops__btn bd-ops__btn--primary"
          disabled={pending}
          onClick={() => move("done")}
        >
          {t("done")}
        </button>
      ) : (
        <button
          type="button"
          className="bd-ops__btn bd-ops__btn--ghost"
          disabled={pending}
          onClick={() => move("pending")}
        >
          {t("reopen")}
        </button>
      )}
      {error ? (
        <p className="guest-requests__error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
