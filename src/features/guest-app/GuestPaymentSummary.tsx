import { getTranslations } from "next-intl/server";
import type { GuestAccessBookingSnapshot } from "@/domain/guest-app/types";
import { chargeLabel, stayAmountDue, type BookingCharge } from "@/domain/payments/charges";
import { roundMoney } from "@/domain/payments/ledger";
import { formatMenuPrice } from "@/domain/menu/types";

type Props = {
  booking: GuestAccessBookingSnapshot;
  /** What was charged to the stay besides the room (orders, minibar). */
  charges: BookingCharge[];
  /** The currency the property bills in. */
  currency: string;
  locale: string;
  phone?: string | null;
};

/**
 * The stay's bill as the guest sees it: the room, each thing charged to it,
 * what was paid and what is left. A cancelled charge is not shown.
 */
export async function GuestPaymentSummary({ booking, charges, currency, locale, phone }: Props) {
  const t = await getTranslations("guestApp.payment");
  const room = booking.totalPrice ?? 0;
  const active = charges.filter((charge) => charge.status === "active");
  const total = stayAmountDue(room, active);
  if (total <= 0) return null;

  const money = (value: number) => formatMenuPrice(Math.round(value * 100), currency, locale);
  const paid = booking.paymentAmountPaid ?? 0;
  const balance = roundMoney(Math.max(0, total - paid));
  const status = balance <= 0 ? "paid" : paid > 0 ? "partial" : "unpaid";

  return (
    <div className="guest-app__payment-summary space-y-4">
      <div className="guest-app__panel">
        {active.length > 0 ? (
          <ul className="guest-app__bill">
            <li className="guest-app__bill-line">
              <span>{t("room")}</span>
              <span>{money(room)}</span>
            </li>
            {active.map((charge) => (
              <li key={charge.id} className="guest-app__bill-line">
                <span>
                  {charge.quantity > 1 ? `${charge.quantity} × ` : ""}
                  {chargeLabel(charge, locale)}
                </span>
                <span>{money(charge.amount)}</span>
              </li>
            ))}
          </ul>
        ) : null}
        <dl className="guest-app__payment-dl">
          <div>
            <dt>{t("total")}</dt>
            <dd>{money(total)}</dd>
          </div>
          <div>
            <dt>{t("paid")}</dt>
            <dd>{money(paid)}</dd>
          </div>
          <div className="guest-app__payment-dl__balance">
            <dt>{t("balance")}</dt>
            <dd>{money(balance)}</dd>
          </div>
        </dl>
      </div>

      <p className="guest-app__subtle text-sm">
        {status === "paid"
          ? t("statusPaid")
          : status === "partial"
            ? t("statusPartial")
            : t("statusUnpaid")}
      </p>
      {balance > 0 && phone?.trim() ? (
        <a href={`tel:${phone.trim()}`} className="guest-btn guest-btn--primary guest-btn--block">
          {t("callToPay")}
        </a>
      ) : null}
    </div>
  );
}
