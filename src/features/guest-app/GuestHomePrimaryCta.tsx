import { Link } from "@/i18n/navigation";
import { getTranslations } from "next-intl/server";
import type { GuestHomePrimaryAction } from "@/domain/guest-app/home-actions";
import { guestAppFeatureHref } from "@/domain/guest-app/routes";

/** The home screen's main button: one action, chosen for the moment of the stay. */
export async function GuestHomePrimaryCta({
  accessCode,
  action,
}: {
  accessCode: string;
  action: GuestHomePrimaryAction;
}) {
  const t = await getTranslations("guestApp.home");
  return (
    <Link
      href={guestAppFeatureHref(accessCode, action.featureId)}
      className="guest-btn guest-btn--primary guest-btn--block"
    >
      {t(action.labelKey)}
    </Link>
  );
}
