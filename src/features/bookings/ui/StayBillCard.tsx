"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { formatMenuPrice, pickMenuText } from "@/domain/menu/types";
import {
  CHARGE_DESCRIPTION_MAX,
  activeChargesTotal,
  canVoidCharge,
  chargeLabel,
  type StayBillData,
} from "@/domain/payments/charges";
import { addStayChargeAction, voidStayChargeAction } from "@/features/bookings/charge-actions";
import { GuestOrderButtons } from "@/features/guest-requests/ui/GuestOrdersBoard";

/**
 * What the stay owes besides the room: delivered menu orders and what staff
 * charged by hand, each cancellable until an invoice includes it; open orders
 * above, and a line to charge something now.
 */
export function StayBillCard({ bookingId, bill }: { bookingId: string; bill: StayBillData }) {
  const t = useTranslations("admin.pages.bookingDetail.bill");
  const locale = useLocale();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [description, setDescription] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [price, setPrice] = useState("");
  const [vatRate, setVatRate] = useState(bill.vat.defaultRate);
  const [voiding, setVoiding] = useState<string | null>(null);

  const money = (value: number) => formatMenuPrice(Math.round(value * 100), bill.currency, locale);
  const total = activeChargesTotal(bill.charges);

  function add(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await addStayChargeAction(bookingId, {
        description,
        quantity,
        unitPrice: price,
        vatRate,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setDescription("");
      setQuantity(1);
      setPrice("");
      router.refresh();
    });
  }

  function voidCharge(chargeId: string) {
    setError(null);
    startTransition(async () => {
      const result = await voidStayChargeAction(chargeId);
      setVoiding(null);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="bd-card bd-card--tight">
      <p className="bd-card__title">{t("title")}</p>

      {bill.openOrders.length > 0 ? (
        <ul className="bd-guest-requests">
          {bill.openOrders.map((order) => (
            <li key={order.id} className="bd-guest-requests__item">
              <p className="guest-requests__kind">
                {t(`orderStatus.${order.status}`)} ·{" "}
                {order.items
                  .map((line) => `${line.quantity} × ${pickMenuText(line.name, locale)}`)
                  .join(", ")}
              </p>
              {order.note ? <p className="guest-requests__message">“{order.note}”</p> : null}
              <div className="bd-guest-requests__meta">
                <span>{money(order.total)}</span>
                <GuestOrderButtons order={order} />
              </div>
            </li>
          ))}
        </ul>
      ) : null}

      {bill.charges.length > 0 ? (
        <>
          <ul className="stay-charges__list">
            {bill.charges.map((charge) => (
              <li
                key={charge.id}
                className="stay-charges__line"
                data-void={charge.status === "void" ? "1" : undefined}
              >
                <span className="stay-charges__what">
                  {charge.quantity > 1 ? `${charge.quantity} × ` : ""}
                  {chargeLabel(charge, locale)}
                  <span className="stay-charges__meta">
                    {[
                      charge.source === "guest_order" ? t("fromOrder") : t("byHand"),
                      bill.vat.enabled ? t("vat", { rate: charge.vatRate }) : null,
                      charge.status === "void"
                        ? t("voided")
                        : charge.invoiceId
                          ? t("invoiced")
                          : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
                <span className="stay-charges__amount">{money(charge.amount)}</span>
                {canVoidCharge(charge) ? (
                  voiding === charge.id ? (
                    <button
                      type="button"
                      className="guest-requests__btn guest-requests__btn--danger"
                      disabled={pending}
                      onClick={() => voidCharge(charge.id)}
                    >
                      {t("confirmVoid")}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="guest-requests__btn"
                      disabled={pending}
                      onClick={() => setVoiding(charge.id)}
                    >
                      {t("void")}
                    </button>
                  )
                ) : (
                  <span />
                )}
              </li>
            ))}
          </ul>
          <p className="stay-charges__total">
            <span>{t("total")}</span>
            <span>{money(total)}</span>
          </p>
        </>
      ) : bill.openOrders.length === 0 ? (
        <p className="guest-requests__message">{t("empty")}</p>
      ) : null}

      <form className="stay-charges__form" onSubmit={add}>
        <label>
          <span>{t("description")}</span>
          <input
            value={description}
            maxLength={CHARGE_DESCRIPTION_MAX}
            placeholder={t("descriptionPlaceholder")}
            onChange={(event) => setDescription(event.target.value)}
            required
            minLength={2}
          />
        </label>
        <label>
          <span>{t("quantity")}</span>
          <input
            type="number"
            min={1}
            max={999}
            value={quantity}
            onChange={(event) => setQuantity(Math.max(1, Math.floor(Number(event.target.value))))}
          />
        </label>
        <label>
          <span>{t("unitPrice", { currency: bill.currency })}</span>
          <input
            inputMode="decimal"
            value={price}
            placeholder="0,00"
            onChange={(event) => setPrice(event.target.value)}
            required
          />
        </label>
        {bill.vat.enabled ? (
          <label>
            <span>{t("vatLabel")}</span>
            <select value={vatRate} onChange={(event) => setVatRate(Number(event.target.value))}>
              {bill.vat.choices.map((rate) => (
                <option key={rate} value={rate}>
                  {rate}%
                </option>
              ))}
            </select>
          </label>
        ) : (
          <span />
        )}
        <button
          type="submit"
          className="guest-requests__btn guest-requests__btn--primary"
          disabled={pending}
        >
          {t("add")}
        </button>
      </form>
      {error ? (
        <p className="guest-requests__error" role="alert">
          {error}
        </p>
      ) : null}
      <p className="stay-charges__meta">
        {t("invoiceNote")}{" "}
        <Link href={`/admin/bookings/${bookingId}/factura`} className="bd-link">
          {t("invoiceLink")}
        </Link>
      </p>
    </div>
  );
}
