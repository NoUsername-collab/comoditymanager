import { getTranslations } from "next-intl/server";

function mapsUrl(address: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
}

/** Directions to the property. Calling reception has its own button on every screen. */
export async function GuestAppQuickActions({ address }: { address?: string | null }) {
  const t = await getTranslations("guestApp.home");
  const place = address?.trim();
  if (!place) return null;

  return (
    <div className="guest-app__quick-actions">
      <a
        href={mapsUrl(place)}
        target="_blank"
        rel="noopener noreferrer"
        className="guest-app__quick-action"
      >
        <span aria-hidden>📍</span>
        <span>{t("getDirections")}</span>
      </a>
    </div>
  );
}
