"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { countNewGuestRequestsAction } from "@/features/guest-requests/actions";

const POLL_MS = 30_000;

/**
 * The panel's line for guest requests no one has taken yet; it asks again every
 * half minute while the panel is in sight, so a new request shows without reloading.
 */
export function GuestRequestsAlert({ initialCount }: { initialCount: number }) {
  const t = useTranslations("admin.layout");
  const [count, setCount] = useState(initialCount);

  useEffect(() => setCount(initialCount), [initialCount]);

  useEffect(() => {
    let cancelled = false;
    const id = window.setInterval(async () => {
      if (document.visibilityState !== "visible") return;
      const next = await countNewGuestRequestsAction().catch(() => null);
      if (!cancelled && next !== null) setCount(next);
    }, POLL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, []);

  if (count <= 0) return null;
  return (
    <div
      className="admin-hud-alert admin-hud-alert--guest px-4 py-1.5 text-center text-xs"
      role="status"
    >
      <Link href="/admin/cereri" className="admin-hud-alert__link">
        {t("guestRequestCount", { count })}
      </Link>{" "}
      {t("guestRequestSuffix")}
    </div>
  );
}
