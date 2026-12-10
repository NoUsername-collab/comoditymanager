"use client";

import { createContext, useContext, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { ORDER_MAX_QUANTITY, ORDER_NOTE_MAX } from "@/domain/guest-app/order";
import { formatMenuPrice } from "@/domain/menu/types";
import { placeGuestOrderAction } from "@/features/guest-app/actions/stay";
import { useGuestAppToast } from "@/features/guest-app/GuestAppToast";

type OrderDish = { id: string; name: string; priceMinor: number };

type OrderState = {
  quantity: (dishId: string) => number;
  change: (dishId: string, step: 1 | -1) => void;
};

const OrderContext = createContext<OrderState | null>(null);

/**
 * Ordering from the menu: dishes go in an order with the buttons beside them,
 * a bar at the bottom keeps the running total, and the guest sends it from
 * there with a word for the kitchen. Nothing is paid here: a delivered order
 * goes on the room's bill.
 */
export function GuestMenuOrdering({
  accessCode,
  currency,
  dishes,
  children,
}: {
  accessCode: string;
  currency: string;
  dishes: OrderDish[];
  children: React.ReactNode;
}) {
  const t = useTranslations("guestApp.order");
  const locale = useLocale();
  const router = useRouter();
  const { showToast } = useGuestAppToast();
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const byId = useMemo(() => new Map(dishes.map((d) => [d.id, d])), [dishes]);
  const lines = Object.entries(quantities)
    .filter(([id, quantity]) => quantity > 0 && byId.has(id))
    .map(([id, quantity]) => ({ dish: byId.get(id)!, quantity }));
  const count = lines.reduce((sum, line) => sum + line.quantity, 0);
  const totalMinor = lines.reduce((sum, line) => sum + line.quantity * line.dish.priceMinor, 0);
  const price = (minor: number) => formatMenuPrice(minor, currency, locale);

  const state = useMemo<OrderState>(
    () => ({
      quantity: (dishId) => quantities[dishId] ?? 0,
      change: (dishId, step) =>
        setQuantities((current) => {
          const next = Math.min(ORDER_MAX_QUANTITY, Math.max(0, (current[dishId] ?? 0) + step));
          return { ...current, [dishId]: next };
        }),
    }),
    [quantities],
  );

  function send() {
    setError(null);
    startTransition(async () => {
      const result = await placeGuestOrderAction({
        accessCode,
        lines: lines.map((line) => ({ itemId: line.dish.id, quantity: line.quantity })),
        note: note.trim(),
      });
      if (!result.ok) {
        const key = `errors.${result.error}` as "errors.generic";
        setError(
          t.has(key)
            ? t(key, { name: result.name ?? "", hours: result.hours ?? "" })
            : t("errors.generic"),
        );
        return;
      }
      setQuantities({});
      setNote("");
      setOpen(false);
      showToast(t("sentToast"));
      router.refresh();
    });
  }

  return (
    <OrderContext.Provider value={state}>
      {children}

      {count > 0 ? (
        <div className="guest-order-bar" role="region" aria-label={t("barLabel")}>
          {open ? (
            <div className="guest-order-sheet">
              <div className="guest-order-sheet__head">
                <h2 className="guest-order-sheet__title">{t("title")}</h2>
                <button
                  type="button"
                  className="guest-order-sheet__close"
                  onClick={() => setOpen(false)}
                  aria-label={t("close")}
                >
                  ×
                </button>
              </div>
              <ul className="guest-order-sheet__lines">
                {lines.map(({ dish, quantity }) => (
                  <li key={dish.id} className="guest-order-sheet__line">
                    <span className="guest-order-sheet__name">{dish.name}</span>
                    <Stepper dishId={dish.id} name={dish.name} />
                    <span className="guest-order-sheet__amount">
                      {price(quantity * dish.priceMinor)}
                    </span>
                  </li>
                ))}
              </ul>
              <label className="guest-order-sheet__note">
                <span>{t("noteLabel")}</span>
                <textarea
                  value={note}
                  maxLength={ORDER_NOTE_MAX}
                  rows={2}
                  placeholder={t("notePlaceholder")}
                  onChange={(event) => setNote(event.target.value)}
                />
              </label>
              <p className="guest-order-sheet__room">{t("chargedToRoom")}</p>
              {error ? (
                <p className="guest-order-sheet__error" role="alert">
                  {error}
                </p>
              ) : null}
              <button
                type="button"
                className="guest-btn guest-btn--primary guest-btn--block"
                onClick={send}
                disabled={pending}
              >
                {pending ? t("sending") : t("send", { total: price(totalMinor) })}
              </button>
            </div>
          ) : (
            <button type="button" className="guest-order-bar__button" onClick={() => setOpen(true)}>
              <span>{t("count", { count })}</span>
              <strong>{price(totalMinor)}</strong>
              <span className="guest-order-bar__see">{t("see")}</span>
            </button>
          )}
        </div>
      ) : null}
    </OrderContext.Provider>
  );
}

function Stepper({ dishId, name }: { dishId: string; name: string }) {
  const t = useTranslations("guestApp.order");
  const order = useContext(OrderContext);
  if (!order) return null;
  const quantity = order.quantity(dishId);
  return (
    <span className="guest-order-stepper">
      <button
        type="button"
        onClick={() => order.change(dishId, -1)}
        aria-label={t("less", { name })}
      >
        −
      </button>
      <span aria-live="polite">{quantity}</span>
      <button
        type="button"
        onClick={() => order.change(dishId, 1)}
        disabled={quantity >= ORDER_MAX_QUANTITY}
        aria-label={t("more", { name })}
      >
        +
      </button>
    </span>
  );
}

/** "Add" beside a dish, then − 1 + once it is in the order. */
export function GuestDishAdd({ dishId, name }: { dishId: string; name: string }) {
  const t = useTranslations("guestApp.order");
  const order = useContext(OrderContext);
  if (!order) return null;
  if (order.quantity(dishId) === 0) {
    return (
      <button
        type="button"
        className="guest-order-add"
        onClick={() => order.change(dishId, 1)}
        aria-label={t("addNamed", { name })}
      >
        {t("add")}
      </button>
    );
  }
  return <Stepper dishId={dishId} name={name} />;
}
