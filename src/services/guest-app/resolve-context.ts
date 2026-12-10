import { cache } from "react";
import { pickLocalized } from "@/features/public-site/domain/localized";
import { galleryPhotos, readGalleryAlbums } from "@/features/public-site/domain/gallery";
import type { PublicMediaPhoto } from "@/features/public-site/domain/types";
import { findSection } from "@/features/public-site/domain/order-sections";
import type { PublicBenefitItem, PublicSiteConfig } from "@/features/public-site/domain/types";
import type { GuestPrecheckinPrefill } from "@/domain/guest-app/precheckin-prefill";
import {
  guestRequestFromRow,
  type GuestReceptionRequestSnapshot,
} from "@/domain/guest-app/reception-request";
import type {
  GuestAccessBookingSnapshot,
  GuestAppContent,
  GuestAppHotelContent,
  GuestAppListItem,
  GuestAppSettings,
} from "@/domain/guest-app/types";
import { getPublicSiteConfig } from "@/services/public-site/queries";
import { getPensionIdentity } from "@/services/pension-identity";
import { resolveHotelContactWithPrimary } from "@/domain/settings/pension-identity";
import { loadGuestPrecheckinPrefill } from "@/services/guest-app/precheckin-prefill";
import { loadGuestMenu } from "@/services/guest-app/menu";
import type { GuestMenuSection } from "@/domain/menu/guest-view";
import { canOrderNow, orderFromRow, type GuestOrder } from "@/domain/guest-app/order";
import { chargeFromRow, type BookingCharge } from "@/domain/payments/charges";
import { getPropertyCurrency } from "@/services/menu";

type GuestGalleryDisplayItem = {
  id: string;
  url: string;
  caption?: string;
};

export type GuestAppResolvedContext = {
  settings: GuestAppSettings;
  booking: GuestAccessBookingSnapshot;
  locale: string;
  hotel: GuestAppHotelContent;
  wifi: GuestAppContent["wifi"];
  travelTips: string[];
  facilities: GuestAppListItem[];
  services: GuestAppListItem[];
  /** The property's menu, in the guest's language; empty when it has none. */
  menu: GuestMenuSection[];
  galleryItems: GuestGalleryDisplayItem[];
  greenStay: GuestAppContent["greenStay"];
  precheckinSubmitted: boolean;
  precheckinPrefill: GuestPrecheckinPrefill;
  greenStayPendingDates: string[];
  feedbackSubmitted: boolean;
  receptionRequests: GuestReceptionRequestSnapshot[];
  stayHours: { checkIn: string; checkOut: string } | null;
  /** The currency the property bills in (menu prices, the bill). */
  currency: string;
  /** Ordering from the menu: offered by the property, and open to this stay now (guest in). */
  ordering: { enabled: boolean; open: boolean };
  /** The stay's orders, newest first. */
  orders: GuestOrder[];
  /** What was charged to the stay besides the room, cancelled charges included. */
  charges: BookingCharge[];
};

function mapBenefits(items: PublicBenefitItem[], locale: string): GuestAppListItem[] {
  return items
    .map((item, index) => ({
      icon: item.icon,
      title: pickLocalized(item.title, locale),
      description: pickLocalized(item.text, locale),
    }))
    .filter((item) => item.title.trim().length > 0);
}

/** The site gallery's photos (its albums of the photo library), described in the guest's language. */
function mapGallery(photos: PublicMediaPhoto[], locale: string): GuestGalleryDisplayItem[] {
  return photos.map((photo) => ({
    id: photo.id,
    url: photo.url,
    caption: pickLocalized(photo.alt, locale, [""]) || undefined,
  }));
}

function mergeHotel(
  guest: GuestAppHotelContent | undefined,
  publicConfig: PublicSiteConfig | null,
  locale: string,
): GuestAppHotelContent {
  const intro = findSection(publicConfig?.sections, "intro", { visibleOnly: true });
  const introBody = intro?.payload.body ? pickLocalized(intro.payload.body, locale) : undefined;
  const introLead = intro?.payload.lead ? pickLocalized(intro.payload.lead, locale) : undefined;

  return {
    shortDescription: guest?.shortDescription?.trim() || introLead || undefined,
    longDescription: guest?.longDescription?.trim() || introBody || undefined,
    address: guest?.address?.trim() || undefined,
    phone: guest?.phone?.trim() || publicConfig?.contact.phone?.trim() || undefined,
    email: guest?.email?.trim() || publicConfig?.contact.email?.trim() || undefined,
    website: guest?.website?.trim() || undefined,
  };
}

function listItemsOrBenefits(
  custom: GuestAppListItem[] | undefined,
  benefits: GuestAppListItem[],
): GuestAppListItem[] {
  if (custom && custom.length > 0) {
    return custom.filter((item) => item.title.trim().length > 0);
  }
  return benefits;
}

async function loadGuestLiveState(bookingId: string): Promise<{
  precheckinSubmitted: boolean;
  greenStayPendingDates: string[];
  feedbackSubmitted: boolean;
  receptionRequests: GuestReceptionRequestSnapshot[];
  orders: GuestOrder[];
  charges: BookingCharge[];
  currency: string;
}> {
  {
    const { getGuestAppPublicDb } = await import("./public-db");
    const { tenantId, supabase } = await getGuestAppPublicDb();

    const [precheckin, greenRows, feedback, receptionRows, orderRows, chargeRows, currency] =
      await Promise.all([
        supabase
          .from("guest_precheckin_submissions")
          .select("id")
          .eq("tenant_id", tenantId)
          .eq("booking_id", bookingId)
          .maybeSingle(),
        supabase
          .from("guest_green_stay_requests")
          .select("skip_date")
          .eq("tenant_id", tenantId)
          .eq("booking_id", bookingId)
          .eq("status", "pending")
          .order("skip_date", { ascending: true }),
        supabase
          .from("guest_feedback")
          .select("id")
          .eq("tenant_id", tenantId)
          .eq("booking_id", bookingId)
          .maybeSingle(),
        supabase
          .from("guest_reception_requests")
          .select("id, kind, message, status, created_at, handled_at")
          .eq("tenant_id", tenantId)
          .eq("booking_id", bookingId)
          .order("created_at", { ascending: false })
          .limit(8),
        supabase
          .from("guest_orders")
          .select("id, booking_id, status, items, total, note, created_at, handled_at")
          .eq("tenant_id", tenantId)
          .eq("booking_id", bookingId)
          .order("created_at", { ascending: false })
          .limit(20),
        supabase
          .from("booking_charges")
          .select(
            "id, booking_id, source, order_id, description, quantity, unit_price, amount, vat_rate, invoice_id, status, created_at, voided_at",
          )
          .eq("tenant_id", tenantId)
          .eq("booking_id", bookingId)
          .order("created_at", { ascending: true }),
        getPropertyCurrency(tenantId),
      ]);

    const precheckinSubmitted = Boolean(precheckin.data);
    const greenStayPendingDates = greenRows.data?.map((row) => String(row.skip_date)) ?? [];
    const feedbackSubmitted = Boolean(feedback.data);
    const receptionRequests: GuestReceptionRequestSnapshot[] = (receptionRows.data ?? []).map(
      (row) => guestRequestFromRow(row as Record<string, unknown>),
    );

    if (orderRows.error) throw new Error(orderRows.error.message);
    if (chargeRows.error) throw new Error(chargeRows.error.message);

    return {
      precheckinSubmitted,
      greenStayPendingDates,
      feedbackSubmitted,
      receptionRequests,
      orders: (orderRows.data ?? []).map((row) => orderFromRow(row as Record<string, unknown>)),
      charges: (chargeRows.data ?? []).map((row) => chargeFromRow(row as Record<string, unknown>)),
      currency,
    };
  }
}

/** Cached per request: the stay's layout (its menu) and its page read the same context. */
export const resolveGuestAppContext = cache(async function resolveGuestAppContext(
  settings: GuestAppSettings,
  booking: GuestAccessBookingSnapshot,
  locale: string,
): Promise<GuestAppResolvedContext> {
  const publicConfigPromise = getPublicSiteConfig().catch(() => null);
  const identityPromise = settings.usePrimaryContact
    ? getPensionIdentity().catch(() => null)
    : Promise.resolve(null);

  // A menu that cannot be read leaves the section out rather than the whole app.
  const menuPromise = publicConfigPromise
    .then((config) => loadGuestMenu(locale, config?.primaryLocale ?? "ro"))
    .catch(() => []);

  const [publicConfig, identity, liveState, precheckinPrefill, menu] = await Promise.all([
    publicConfigPromise,
    identityPromise,
    loadGuestLiveState(booking.id),
    loadGuestPrecheckinPrefill(booking),
    menuPromise,
  ]);
  const hotelSource =
    settings.usePrimaryContact && identity
      ? {
          ...settings.content.hotel,
          ...resolveHotelContactWithPrimary(
            identity.contact,
            settings.content.hotel,
            true,
            identity.address,
          ),
        }
      : settings.content.hotel;

  const benefitsSection = findSection(publicConfig?.sections, "benefits", { visibleOnly: true });
  const benefits = benefitsSection ? mapBenefits(benefitsSection.payload.items ?? [], locale) : [];

  const gallerySection = findSection(publicConfig?.sections, "gallery", { visibleOnly: true });
  const galleryFromSite = gallerySection
    ? mapGallery(
        galleryPhotos(publicConfig?.media ?? [], readGalleryAlbums(gallerySection.payload.albums)),
        locale,
      )
    : [];

  // The booked room types' photos from the photo library; a type can have several.
  const roomGallery: GuestGalleryDisplayItem[] = booking.roomImageUrls.map((url, index) => ({
    id: `room-${index}`,
    url,
  }));

  const galleryItems = [...galleryFromSite, ...roomGallery];

  return {
    settings,
    booking,
    locale,
    hotel: mergeHotel(hotelSource, publicConfig, locale),
    wifi: settings.content.wifi,
    travelTips: settings.content.travelTips ?? [],
    facilities: listItemsOrBenefits(settings.content.facilities, benefits),
    services: listItemsOrBenefits(settings.content.services, benefits),
    menu,
    galleryItems,
    greenStay: settings.content.greenStay,
    precheckinPrefill,
    stayHours: stayHoursFrom(publicConfig?.checkInTime, publicConfig?.checkOutTime),
    ordering: {
      enabled: settings.content.orders?.enabled === true && menu.length > 0,
      open: canOrderNow({
        checkedInAt: booking.checkedInAt,
        checkedOutAt: booking.checkedOutAt ?? null,
      }),
    },
    ...liveState,
  };
});

function stayHoursFrom(
  checkIn: string | undefined,
  checkOut: string | undefined,
): { checkIn: string; checkOut: string } | null {
  const checkInTime = checkIn?.trim().slice(0, 5);
  const checkOutTime = checkOut?.trim().slice(0, 5);
  if (!checkInTime || !checkOutTime) return null;
  return { checkIn: checkInTime, checkOut: checkOutTime };
}
