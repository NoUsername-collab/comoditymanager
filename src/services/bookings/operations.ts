import { unstable_cache } from "next/cache";
import type { GuestFlagLevel } from "@/domain/guest/types";
import { CACHE_TAGS } from "@/lib/cache-tags";
import { isAtLeastOneNight } from "@/domain/booking/conflict";
import { storableChildAges, type Party } from "@/domain/availability/party";
import {
  buildCheckoutActivityMetadata,
  shouldBlockCheckoutForUnpaid,
} from "@/domain/booking/checkout-readiness";
import { operativeCheckInDateFromAt } from "@/domain/booking/operative-checkin";
import { getCheckinByBookingId } from "@/services/checkin/queries";
import { getCheckinSettings } from "@/services/checkin/settings";
import type { BookingStatus } from "@/domain/booking/types";
import { addDays, parseIso } from "@/lib/stay-dates";
import { logAdminActivity, logAdminActivityFromSession } from "@/services/activity-log";
import {
  bookingHasSplitSegments,
  shiftAllSegmentsByDays,
  syncBookingRoomSegments,
} from "@/services/booking-segments";
import { assertValidGuestPhone, isValidGuestPhone, normalizePhone } from "@/domain/guest/normalize";
import { resolveGuestForBooking } from "@/services/guest-booking-resolve";
import { listGuestProfileSummaries, resolveGuestAlertSnapshot } from "@/services/guest-profiles";
import { assertRoomsAvailableForOccupancy } from "@/services/room-occupancy";
import { getStaffUser } from "@/lib/auth/require-admin";
import { getTenantScope } from "@/lib/tenant/scope";
import { parseOperationalTimestamp, isoToDatetimeLocal } from "@/lib/operational-check";
import {
  assertPostCheckoutEditAllowed,
  assertBookingPostCheckoutEditAllowed,
} from "./post-checkout-guard";

import { getBookingById } from "./queries";

async function requireConfirmedBooking(bookingId: string) {
  const booking = await getBookingById(bookingId);
  if (!booking) throw new Error("booking.not_found");
  if (booking.status !== "confirmata") {
    throw new Error("booking.ops_only_for_confirmed");
  }
  return booking;
}

/** Check-in necesită telefon pe rezervare sau pe profilul client legat. */
async function ensureBookingPhoneForCheckIn(bookingId: string): Promise<void> {
  const booking = await requireConfirmedBooking(bookingId);

  if (isValidGuestPhone(booking.guest_phone)) return;

  if (booking.guest_id) {
    const { tenantId, supabase } = await getTenantScope();
    const { data: guest, error } = await supabase
      .from("guests")
      .select("phone, phone_normalized")
      .eq("tenant_id", tenantId)
      .eq("id", booking.guest_id)
      .maybeSingle();
    if (error) throw new Error(error.message);

    if (guest && isValidGuestPhone(guest.phone)) {
      const phone = String(guest.phone).trim();
      const { error: upError } = await supabase
        .from("bookings")
        .update({
          guest_phone: phone,
        })
        .eq("tenant_id", tenantId)
        .eq("id", bookingId);
      if (upError) throw new Error(upError.message);
      return;
    }
  }

  throw new Error("booking.phone_required_for_checkin");
}

export async function updateBookingGuestPhone(bookingId: string, rawPhone: string): Promise<void> {
  assertValidGuestPhone(rawPhone);
  const [booking, { tenantId, supabase }] = await Promise.all([
    getBookingById(bookingId),
    getTenantScope(),
  ]);
  if (!booking) throw new Error("booking.not_found");
  await assertBookingPostCheckoutEditAllowed(booking);

  const phone = rawPhone.trim();
  const phoneNorm = normalizePhone(phone);

  const { error: bookingError } = await supabase
    .from("bookings")
    .update({ guest_phone: phone })
    .eq("tenant_id", tenantId)
    .eq("id", bookingId);
  if (bookingError) throw new Error(bookingError.message);

  if (booking.guest_id && phoneNorm) {
    const { error: guestError } = await supabase
      .from("guests")
      .update({
        phone,
        phone_normalized: phoneNorm,
      })
      .eq("tenant_id", tenantId)
      .eq("id", booking.guest_id);
    if (guestError) throw new Error(guestError.message);
  }

  await logAdminActivityFromSession({
    action: "guest.updated",
    entityType: "booking",
    entityId: bookingId,
    summary: `Telefon actualizat: ${booking.guest_name}`,
    metadata: { guest_id: booking.guest_id },
  });
}

export async function setBookingCheckIn(bookingId: string, at?: string | null): Promise<void> {
  await ensureBookingPhoneForCheckIn(bookingId);
  const booking = await requireConfirmedBooking(bookingId);
  if (booking.actual_check_in_at) {
    throw new Error("booking.checkin_already_recorded");
  }
  if (booking.actual_check_out_at) {
    throw new Error("booking.checkin_after_checkout_not_allowed");
  }

  const opDate = operativeCheckInDateFromAt(at);
  if (opDate !== booking.check_in) {
    throw new Error("booking.checkin_only_on_arrival_day");
  }

  const ts = parseOperationalTimestamp(at);
  const [user, { tenantId, supabase }] = await Promise.all([getStaffUser(), getTenantScope()]);
  const { error } = await supabase
    .from("bookings")
    .update({
      actual_check_in_at: ts,
      actual_check_in_by: user?.id ?? null,
    })
    .eq("tenant_id", tenantId)
    .eq("id", bookingId);

  if (error) throw new Error(error.message);

  await logAdminActivityFromSession({
    action: "booking.checkin.set",
    entityType: "booking",
    entityId: bookingId,
    summary: `Check-in: ${booking.guest_name}`,
    undoable: true,
    metadata: {
      at: ts,
      planned_check_in: booking.check_in,
      planned_check_out: booking.check_out,
    },
  });
}

export async function setBookingCheckOut(bookingId: string, at?: string | null): Promise<void> {
  const [booking, settings, checkin] = await Promise.all([
    requireConfirmedBooking(bookingId),
    getCheckinSettings(),
    getCheckinByBookingId(bookingId),
  ]);
  if (!booking.actual_check_in_at) {
    throw new Error("booking.checkin_required_before_checkout");
  }
  if (booking.actual_check_out_at) {
    throw new Error("booking.checkout_already_recorded");
  }

  if (shouldBlockCheckoutForUnpaid(settings, checkin?.payment_status ?? null)) {
    throw new Error("booking.checkout_blocked_unpaid");
  }

  const ts = parseOperationalTimestamp(at);
  const checkInAt = new Date(booking.actual_check_in_at);
  const checkOutAt = new Date(ts);
  if (checkOutAt < checkInAt) {
    throw new Error("booking.checkout_before_checkin_not_allowed");
  }

  const [user, { tenantId, supabase }] = await Promise.all([getStaffUser(), getTenantScope()]);
  const { error } = await supabase
    .from("bookings")
    .update({
      actual_check_out_at: ts,
      actual_check_out_by: user?.id ?? null,
    })
    .eq("tenant_id", tenantId)
    .eq("id", bookingId);

  if (error) throw new Error(error.message);

  const atLocal = isoToDatetimeLocal(ts);
  const checkoutMeta = buildCheckoutActivityMetadata({
    at: ts,
    atLocal,
    plannedCheckOut: booking.check_out,
    settings,
  });
  const earlyDeparture = checkoutMeta.early_departure === true;

  await logAdminActivityFromSession({
    action: "booking.checkout.set",
    entityType: "booking",
    entityId: bookingId,
    summary: earlyDeparture
      ? `Check-out devreme: ${booking.guest_name}`
      : `Check-out: ${booking.guest_name}`,
    undoable: true,
    metadata: {
      ...checkoutMeta,
      actual_check_in_at: booking.actual_check_in_at,
    },
  });
}

export async function editBookingCheckIn(bookingId: string, at?: string | null): Promise<void> {
  const booking = await requireConfirmedBooking(bookingId);
  if (!booking.actual_check_in_at) {
    throw new Error("booking.checkin_not_recorded");
  }

  if (booking.actual_check_out_at) {
    await assertBookingPostCheckoutEditAllowed(booking);
  }

  const ts = parseOperationalTimestamp(at);
  if (booking.actual_check_out_at) {
    const checkOutAt = new Date(booking.actual_check_out_at);
    const editedCheckInAt = new Date(ts);
    if (editedCheckInAt > checkOutAt) {
      throw new Error("booking.checkout_before_checkin_not_allowed");
    }
  }

  const [user, { tenantId, supabase }] = await Promise.all([getStaffUser(), getTenantScope()]);
  const { error } = await supabase
    .from("bookings")
    .update({
      actual_check_in_at: ts,
      actual_check_in_by: user?.id ?? null,
    })
    .eq("tenant_id", tenantId)
    .eq("id", bookingId);

  if (error) throw new Error(error.message);

  await logAdminActivityFromSession({
    action: "booking.checkin.set",
    entityType: "booking",
    entityId: bookingId,
    summary: `Check-in editat: ${booking.guest_name}`,
    undoable: true,
    metadata: {
      previous_at: booking.actual_check_in_at,
      new_at: ts,
      actual_check_out_at: booking.actual_check_out_at,
    },
  });
}

export async function editBookingCheckOut(bookingId: string, at?: string | null): Promise<void> {
  await assertPostCheckoutEditAllowed(bookingId);
  const booking = await requireConfirmedBooking(bookingId);
  if (!booking.actual_check_in_at) {
    throw new Error("booking.checkin_required_before_checkout");
  }
  if (!booking.actual_check_out_at) {
    throw new Error("booking.checkout_not_recorded");
  }

  const ts = parseOperationalTimestamp(at);
  const checkInAt = new Date(booking.actual_check_in_at);
  const editedCheckOutAt = new Date(ts);
  if (editedCheckOutAt < checkInAt) {
    throw new Error("booking.checkout_before_checkin_not_allowed");
  }

  const settings = await getCheckinSettings();

  const [user, { tenantId, supabase }] = await Promise.all([getStaffUser(), getTenantScope()]);
  const { error } = await supabase
    .from("bookings")
    .update({
      actual_check_out_at: ts,
      actual_check_out_by: user?.id ?? null,
    })
    .eq("tenant_id", tenantId)
    .eq("id", bookingId);

  if (error) throw new Error(error.message);

  const atLocal = isoToDatetimeLocal(ts);
  const checkoutMeta = buildCheckoutActivityMetadata({
    at: ts,
    atLocal,
    plannedCheckOut: booking.check_out,
    settings,
  });
  const earlyDeparture = checkoutMeta.early_departure === true;

  await logAdminActivityFromSession({
    action: "booking.checkout.set",
    entityType: "booking",
    entityId: bookingId,
    summary: earlyDeparture
      ? `Check-out devreme editat: ${booking.guest_name}`
      : `Check-out editat: ${booking.guest_name}`,
    undoable: true,
    metadata: {
      ...checkoutMeta,
      previous_at: booking.actual_check_out_at,
      new_at: ts,
      actual_check_in_at: booking.actual_check_in_at,
    },
  });
}

export async function undoBookingCheckIn(bookingId: string): Promise<void> {
  const [booking, { tenantId, supabase }] = await Promise.all([
    requireConfirmedBooking(bookingId),
    getTenantScope(),
  ]);
  const { getCheckinByBookingId } = await import("@/services/checkin/queries");
  const { deleteCheckinsForBooking } = await import("@/services/checkin/sync");
  const existingWizardCheckin = await getCheckinByBookingId(bookingId).catch(() => null);

  if (!booking.actual_check_in_at && !existingWizardCheckin) {
    throw new Error("booking.checkin_not_recorded");
  }
  if (booking.actual_check_out_at) {
    throw new Error("booking.undo_checkout_first");
  }

  if (existingWizardCheckin) {
    await deleteCheckinsForBooking(bookingId);
  }

  const { error } = await supabase
    .from("bookings")
    .update({
      actual_check_in_at: null,
      actual_check_in_by: null,
    })
    .eq("tenant_id", tenantId)
    .eq("id", bookingId);

  if (error) throw new Error(error.message);

  await logAdminActivityFromSession({
    action: "booking.checkin.undo",
    entityType: "booking",
    entityId: bookingId,
    summary: `Check-in anulat: ${booking.guest_name}`,
    metadata: { previous_at: booking.actual_check_in_at },
  });
}

export async function undoBookingCheckOut(bookingId: string): Promise<void> {
  await assertPostCheckoutEditAllowed(bookingId);
  const [booking, { tenantId, supabase }] = await Promise.all([
    requireConfirmedBooking(bookingId),
    getTenantScope(),
  ]);
  if (!booking.actual_check_out_at) {
    throw new Error("booking.checkout_not_recorded");
  }
  const { error } = await supabase
    .from("bookings")
    .update({
      actual_check_out_at: null,
      actual_check_out_by: null,
    })
    .eq("tenant_id", tenantId)
    .eq("id", bookingId);

  if (error) throw new Error(error.message);

  await logAdminActivityFromSession({
    action: "booking.checkout.undo",
    entityType: "booking",
    entityId: bookingId,
    summary: `Check-out anulat: ${booking.guest_name}`,
    metadata: { previous_at: booking.actual_check_out_at },
  });
}

/**
 * Moves a booking to new dates and party. Rooms already assigned must still host the party
 * on the new dates (child rules, cots, people limits, extra-bed and cot stock), otherwise
 * "booking.rooms_cannot_host_party". The change is logged as undoable.
 */
export async function editBookingDates(
  bookingId: string,
  input: { checkIn: string; checkOut: string; party: Party },
): Promise<void> {
  const { checkIn, checkOut, party } = input;
  const { tenantId, supabase } = await getTenantScope();
  const before = await getBookingById(bookingId);
  if (!before) throw new Error("booking.not_found");
  await assertBookingPostCheckoutEditAllowed(before);

  if (before.room_ids.length > 0) {
    const { quoteStayForRooms } = await import("@/services/stay-quote");
    try {
      await quoteStayForRooms({
        party,
        roomIds: before.room_ids,
        checkIn,
        checkOut,
        excludeBookingId: bookingId,
      });
    } catch {
      throw new Error("booking.rooms_cannot_host_party");
    }
  }

  const numAdults = party.adults;
  const numChildren = party.childAges.length;
  const childrenAges = storableChildAges(party);
  const { error } = await supabase
    .from("bookings")
    .update({
      check_in: checkIn,
      check_out: checkOut,
      num_adults: numAdults,
      num_children: numChildren,
      children_ages: childrenAges,
      children_separate_room: party.childrenSeparateRoom,
      has_minor: numChildren > 0,
    })
    .eq("tenant_id", tenantId)
    .eq("id", bookingId);
  if (error) throw new Error(error.message);

  // Rooms already assigned follow the new dates.
  await syncBookingRoomSegments(bookingId).catch(() => {});

  await logAdminActivityFromSession({
    action: "booking.dates_edited",
    entityType: "booking",
    entityId: bookingId,
    summary: `Date modificate: ${checkIn} → ${checkOut}, ${numAdults}A/${numChildren}C`,
    undoable: true,
    metadata: {
      check_in: checkIn,
      check_out: checkOut,
      num_adults: numAdults,
      num_children: numChildren,
      children_ages: childrenAges,
      prev_check_in: before.check_in,
      prev_check_out: before.check_out,
      prev_num_adults: before.num_adults,
      prev_num_children: before.num_children,
      prev_children_ages: before.children_ages,
      prev_children_separate_room: before.children_separate_room,
    },
  });
}
