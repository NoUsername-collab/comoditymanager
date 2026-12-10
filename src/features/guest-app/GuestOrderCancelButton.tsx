"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { cancelGuestOrderAction } from "@/features/guest-app/actions/stay";
import { useGuestAppToast } from "@/features/guest-app/GuestAppToast";

/** Calls back an order nobody has started on yet. */
export function GuestOrderCancelButton({
  accessCode,
  orderId,
}: {
  accessCode: string;
  orderId: string;
}) {
  const t = useTranslations("guestApp.order");
  const router = useRouter();
  const { showToast } = useGuestAppToast();
  const [pending, startTransition] = useTransition();

  return (
    <button
      type="button"
      className="guest-orders__cancel"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const result = await cancelGuestOrderAction({ accessCode, orderId });
          showToast(
            result.ok
              ? t("cancelledToast")
              : t(result.error === "orderTaken" ? "errors.orderTaken" : "errors.generic"),
          );
          router.refresh();
        })
      }
    >
      {t("cancel")}
    </button>
  );
}
