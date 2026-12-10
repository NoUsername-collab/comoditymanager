import { getTranslations } from "next-intl/server";
import { guestCanCancel, type GuestOrder } from "@/domain/guest-app/order";
import { formatMenuPrice, pickMenuText } from "@/domain/menu/types";
import { GuestOrderCancelButton } from "@/features/guest-app/GuestOrderCancelButton";

function sentAt(iso: string, locale: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit" }).format(date);
}

/** The stay's orders, newest first, each with how far the kitchen got with it. */
export async function GuestOrdersList({
  orders,
  accessCode,
  currency,
  locale,
}: {
  orders: GuestOrder[];
  accessCode: string;
  currency: string;
  locale: string;
}) {
  if (orders.length === 0) return null;
  const t = await getTranslations("guestApp.order");

  return (
    <section className="guest-orders" aria-labelledby="guest-orders-title">
      <h2 id="guest-orders-title" className="guest-orders__title">
        {t("yours")}
      </h2>
      <ul className="guest-orders__list">
        {orders.map((order) => (
          <li key={order.id} className="guest-orders__item" data-status={order.status}>
            <div className="guest-orders__top">
              <span className="guest-orders__status">{t(`status.${order.status}`)}</span>
              <span className="guest-orders__when">{sentAt(order.createdAt, locale)}</span>
            </div>
            <p className="guest-orders__lines">
              {order.items
                .map((line) => `${line.quantity} × ${pickMenuText(line.name, locale)}`)
                .join(", ")}
            </p>
            <div className="guest-orders__bottom">
              <strong>{formatMenuPrice(Math.round(order.total * 100), currency, locale)}</strong>
              {guestCanCancel(order) ? (
                <GuestOrderCancelButton accessCode={accessCode} orderId={order.id} />
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
