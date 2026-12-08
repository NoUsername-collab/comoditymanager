"use client";

import { useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  GUEST_RECEPTION_REQUEST_MAX,
  GUEST_REQUEST_ICONS,
  hasOpenRequestOfKind,
  type GuestQuickRequestKind,
  type GuestReceptionRequestSnapshot,
  type GuestRequestKind,
} from "@/domain/guest-app/reception-request";
import { submitGuestReceptionRequestAction } from "@/features/guest-app/actions/stay";
import { useGuestAppToast } from "@/features/guest-app/GuestAppToast";

type Props = {
  accessCode: string;
  /** The quick requests the property offers, in order. */
  quickKinds: GuestQuickRequestKind[];
  requests: GuestReceptionRequestSnapshot[];
};

function formatSentAt(iso: string, locale: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

/**
 * Asking reception for something: one tap for what guests ask most (towels,
 * cleaning, a taxi…), with words if they like, or a free message. Below, what
 * was sent and how far reception got with it.
 */
export function GuestReceptionRequestForm({ accessCode, quickKinds, requests }: Props) {
  const t = useTranslations("guestApp.receptionRequest");
  const locale = useLocale();
  const { showToast } = useGuestAppToast();
  const [pending, startTransition] = useTransition();
  const [kind, setKind] = useState<GuestRequestKind>("message");
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<GuestReceptionRequestSnapshot[]>(requests);

  const trimmed = message.trim();
  const canSend = kind === "message" ? trimmed.length >= 2 : !hasOpenRequestOfKind(sent, kind);

  function pick(next: GuestRequestKind) {
    setError(null);
    setKind((current) => (current === next ? "message" : next));
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    const request = { kind, message: trimmed };
    startTransition(async () => {
      const result = await submitGuestReceptionRequestAction({ accessCode, ...request });
      if (!result.ok) {
        const key = `errors.${result.error}` as "errors.generic";
        setError(t.has(key) ? t(key) : t("errors.generic"));
        return;
      }
      setSent((current) => [
        {
          id: `local-${Date.now()}`,
          ...request,
          status: "pending",
          createdAt: new Date().toISOString(),
          handledAt: null,
        },
        ...current,
      ]);
      setMessage("");
      setKind("message");
      showToast(request.kind === "message" ? t("sentToast") : t("requestedToast"));
    });
  }

  return (
    <section
      id="reception-request"
      className="guest-app__request"
      aria-labelledby="guest-request-title"
    >
      <h2 id="guest-request-title" className="guest-app__section-title">
        {t("title")}
      </h2>
      <p className="guest-app__subtle text-sm">{t("lead")}</p>
      <form className="guest-app__form space-y-3" onSubmit={handleSubmit}>
        {quickKinds.length > 0 ? (
          <fieldset className="guest-app__quick-requests">
            <legend className="guest-app__field__label">{t("quickTitle")}</legend>
            {quickKinds.map((quick) => {
              const open = hasOpenRequestOfKind(sent, quick);
              return (
                <button
                  key={quick}
                  type="button"
                  className="guest-app__quick-request"
                  aria-pressed={kind === quick}
                  disabled={open || pending}
                  onClick={() => pick(quick)}
                >
                  <span aria-hidden="true" className="guest-app__quick-request__icon">
                    {GUEST_REQUEST_ICONS[quick]}
                  </span>
                  <span>{t(`kind.${quick}`)}</span>
                  {open ? (
                    <span className="guest-app__quick-request__note">{t("alreadyAsked")}</span>
                  ) : null}
                </button>
              );
            })}
          </fieldset>
        ) : null}
        <label className="guest-app__field">
          <span className="guest-app__field__label">
            {kind === "message" ? t("message") : t("details")}
          </span>
          <textarea
            className="guest-app__field__input"
            rows={3}
            required={kind === "message"}
            maxLength={GUEST_RECEPTION_REQUEST_MAX}
            placeholder={kind === "message" ? t("placeholder") : t(`detailsPlaceholder.${kind}`)}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
          />
        </label>
        {error ? <p className="guest-app__form-error">{error}</p> : null}
        <button
          type="submit"
          className="guest-btn guest-btn--primary guest-btn--block"
          disabled={pending || !canSend}
        >
          {pending
            ? t("submitting")
            : kind === "message"
              ? t("submit")
              : t("submitKind", { kind: t(`kind.${kind}`) })}
        </button>
      </form>
      {sent.length > 0 ? (
        <ul className="guest-app__request-list">
          {sent.map((request) => (
            <li
              key={request.id}
              className={`guest-app__request-item guest-app__request-item--${request.status}`}
            >
              {request.kind !== "message" ? (
                <p className="guest-app__request-item__kind">
                  <span aria-hidden="true">{GUEST_REQUEST_ICONS[request.kind]}</span>{" "}
                  {t(`kind.${request.kind}`)}
                </p>
              ) : null}
              {request.message ? <p>{request.message}</p> : null}
              <p className="guest-app__request-item__meta">
                <span>{formatSentAt(request.createdAt, locale)}</span>
                <span className="guest-app__request-item__status">
                  {t(`status.${request.status}`)}
                </span>
              </p>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
