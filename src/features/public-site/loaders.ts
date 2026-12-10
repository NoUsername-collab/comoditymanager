import { cache } from "react";
import { getStaffUser } from "@/lib/auth/require-admin";
import { withMainLanguageFallback } from "@/features/public-site/domain/languages";
import { loadStaffPublicPreview } from "@/services/admin-dashboard";
import { loadBookingConfirmContext } from "@/services/booking-confirm";
import { getBookingRulesSettings, getStayPricingRules } from "@/services/booking-rules-settings";
import { getPensionSettings } from "@/services/pension-settings";
import { getPublicSiteConfig } from "@/services/public-site/queries";

/** The site as visitors read it: a text not translated yet shows in the main language. */
const loadVisitorSiteConfig = cache(async () =>
  withMainLanguageFallback(await getPublicSiteConfig()),
);

export async function loadPublicSiteConfig() {
  return loadVisitorSiteConfig();
}

export async function loadPublicHomePage() {
  const staffUserPromise = getStaffUser().catch(() => null);
  const [config, staffPreview] = await Promise.all([
    loadVisitorSiteConfig(),
    staffUserPromise.then((user) => (user ? loadStaffPublicPreview().catch(() => null) : null)),
  ]);
  return { config, staffPreview };
}

export async function loadPublicCalendarPage() {
  return loadVisitorSiteConfig();
}

export async function loadReceptionPage() {
  return getPensionSettings().catch(() => null);
}

export async function loadTermsPage() {
  return getBookingRulesSettings().catch(() => null);
}

export async function loadPublicConfirmPage(bookingId: string) {
  const [ctx, pricingRules] = await Promise.all([
    loadBookingConfirmContext(bookingId).catch(() => null),
    getStayPricingRules().catch(() => null),
  ]);
  return { ctx, pricingRules };
}
