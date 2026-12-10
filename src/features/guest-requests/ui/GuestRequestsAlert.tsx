"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { countNewGuestWorkAction } from "@/features/guest-requests/actions";

const POLL_MS = 30_000;

/**
 * The panel's line for guest requests and menu orders no one has taken yet; it
 * asks again every half minute while the panel is in sight, so a new one shows
 * without reloading.
 */
export function GuestRequestsAlert({
  initialRequests,
  initialOrders,
}: {
  initialRequests: number;
  initialOrders: number;
}) {
  const t = useTranslations("admin.layout");
  const [counts, setCounts] = useState({ requests: initialRequests, orders: initialOrders });

  useEffect(
    () => setCounts({ requests: initialRequests, orders: initialOrders }),
    [initialRequests, initialOrders],
  );

  useEffect(() => {
    let cancelled = false;
    const id = window.setInterval(async () => {
      if (document.visibilityState !== "visible") return;
      const next = await countNewGuestWorkAction().catch(() => null);
      if (!cancelled && next !== null) setCounts(next);
    }, POLL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, []);

  const parts = [
    counts.orders > 0 ? t("guestOrderCount", { count: counts.orders }) : null,
    counts.requests > 0 ? t("guestRequestCount", { count: counts.requests }) : null,
  ].filter((part): part is string => part != null);
  if (parts.length === 0) return null;
  return (
    <div
      className="admin-hud-alert admin-hud-alert--guest px-4 py-1.5 text-center text-xs"
      role="status"
    >
      <Link href="/admin/cereri" className="admin-hud-alert__link">
        {parts.join(t("guestAlertAnd"))}
      </Link>{" "}
      {t("guestRequestSuffix")}
    </div>
  );
}
