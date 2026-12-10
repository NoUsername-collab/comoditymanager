"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { formatMenuPrice, pickMenuText } from "@/domain/menu/types";
import type { GuestOrder, StaffGuestOrder } from "@/domain/guest-app/order";
import {
  deliverGuestOrderAction,
  setGuestOrderStatusAction,
} from "@/features/guest-requests/actions";

function minutesSince(iso: string, now: number): number {
  return Math.max(0, Math.round((now - new Date(iso).getTime()) / 60_000));
}

/** Take an order, mark it delivered (which charges it to the room), or cancel it. */
export function GuestOrderButtons({ order }: { order: Pick<GuestOrder, "id" | "status"> }) {
  const t = useTranslations("admin.pages.guestRequests.orders");
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function run(action: () => Promise<{ ok: true } | { ok: false; error: string }>) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setConfirmCancel(false);
      router.refresh();
    });
  }

  if (order.status !== "pending" && order.status !== "preparing") return null;
  return (
    <div className="guest-requests__actions">
      {order.status === "pending" ? (
        <button
          type="button"
          className="guest-requests__btn"
          disabled={pending}
          onClick={() => run(() => setGuestOrderStatusAction(order.id, "preparing"))}
        >
          {t("take")}
        </button>
      ) : null}
      <button
        type="button"
        className="guest-requests__btn guest-requests__btn--primary"
        disabled={pending}
        onClick={() => run(() => deliverGuestOrderAction(order.id))}
      >
        {t("deliver")}
      </button>
      {confirmCancel ? (
        <button
          type="button"
          className="guest-requests__btn guest-requests__btn--danger"
          disabled={pending}
          onClick={() => run(() => setGuestOrderStatusAction(order.id, "cancelled"))}
        >
          {t("confirmCancel")}
        </button>
      ) : (
        <button
          type="button"
          className="guest-requests__btn"
          disabled={pending}
          onClick={() => setConfirmCancel(true)}
        >
          {t("cancel")}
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

function OrderRow({
  order,
  currency,
  now,
}: {
  order: StaffGuestOrder;
  currency: string;
  now: number;
}) {
  const t = useTranslations("admin.pages.guestRequests");
  const tOrders = useTranslations("admin.pages.guestRequests.orders");
  const locale = useLocale();
  const minutes = minutesSince(order.createdAt, now);
  const time = (iso: string) =>
    new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
  const open = order.status === "pending" || order.status === "preparing";
  return (
    <li className={`guest-requests__item guest-requests__item--order-${order.status}`}>
      <div className="guest-requests__who">
        <p className="guest-requests__room">{order.roomLabels.join(", ") || t("noRoom")}</p>
        <Link href={`/admin/bookings/${order.bookingId}`} className="guest-requests__guest">
          {order.guestName || t("guestFallback")}
        </Link>
      </div>
      <div className="guest-requests__text">
        <ul className="guest-requests__order-lines">
          {order.items.map((line, index) => (
            <li key={`${line.menuItemId}-${index}`}>
              <strong>{line.quantity} ×</strong> {pickMenuText(line.name, locale)}
            </li>
          ))}
        </ul>
        {order.note ? <p className="guest-requests__message">“{order.note}”</p> : null}
        <p className="guest-requests__order-total">
          {formatMenuPrice(Math.round(order.total * 100), currency, locale)} ·{" "}
          {tOrders("toRoom")}
        </p>
      </div>
      <div className="guest-requests__side">
        <p
          className={
            open && minutes >= 30
              ? "guest-requests__age guest-requests__age--late"
              : "guest-requests__age"
          }
          title={time(order.createdAt)}
        >
          {order.status === "delivered"
            ? tOrders("deliveredAt", { time: time(order.handledAt ?? order.createdAt) })
            : order.status === "cancelled"
              ? tOrders("cancelledAt", { time: time(order.handledAt ?? order.createdAt) })
              : minutes < 1
                ? t("justNow")
                : minutes < 60
                  ? t("ago", { minutes })
                  : t("agoHours", { hours: Math.floor(minutes / 60) })}
        </p>
        <GuestOrderButtons order={order} />
      </div>
    </li>
  );
}

/**
 * Menu orders, above the requests: new ones first, then those being prepared,
 * then those delivered or cancelled in the last day. The requests board below
 * refreshes the page every half minute, which refreshes these too.
 */
export function GuestOrdersBoard({
  orders,
  currency,
  now,
}: {
  orders: StaffGuestOrder[];
  currency: string;
  now: number;
}) {
  const t = useTranslations("admin.pages.guestRequests.orders");
  const groups = [
    { key: "pending" as const, items: orders.filter((o) => o.status === "pending") },
    { key: "preparing" as const, items: orders.filter((o) => o.status === "preparing") },
    {
      key: "closed" as const,
      items: orders.filter((o) => o.status === "delivered" || o.status === "cancelled"),
    },
  ];
  return (
    <div className="guest-requests guest-requests--orders">
      {groups.map((group) =>
        group.items.length > 0 ? (
          <section key={group.key} aria-labelledby={`guest-orders-${group.key}`}>
            <h2 id={`guest-orders-${group.key}`} className="guest-requests__group">
              {t(`group.${group.key}`, { count: group.items.length })}
            </h2>
            <ul className="guest-requests__list">
              {group.items.map((order) => (
                <OrderRow key={order.id} order={order} currency={currency} now={now} />
              ))}
            </ul>
          </section>
        ) : null,
      )}
    </div>
  );
}
