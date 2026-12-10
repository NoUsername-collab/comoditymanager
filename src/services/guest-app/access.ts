import { accessCodeCandidates } from "@/domain/guest-app/access-code";
import { randomBytes } from "node:crypto";
import { cache } from "react";
import {
  guestAccessClosesOn,
  guestAccessOpensOn,
  isGuestAccessBookingStatusValid,
  isGuestAccessDateValid,
} from "@/domain/guest-app/access-rules";
import type { GuestAccessBookingSnapshot, GuestAccessResult } from "@/domain/guest-app/types";
import { todayIso } from "@/lib/stay-dates";
import { enforceRateLimit, getClientIp, RATE_LIMIT_GUEST_ACCESS } from "@/lib/rate-limit";
import { runInPublicBookingMode } from "@/lib/tenant/scope";
import { withTenantId } from "@/lib/tenant/scope";
import { createPublicAdminClient } from "@/lib/supabase/admin";
import { getGuestAppSettings, getGuestAppSettingsPublic } from "./settings";
import { getGuestAppPublicDb } from "./public-db";
import { roomTypePhotosForTenant } from "@/services/media-library";

function generateAccessCode(): string {
  return randomBytes(9).toString("base64url").slice(0, 12).toLowerCase();
}

async function loadBookingSnapshot(
  bookingId: string,
  tenantId: string,
): Promise<GuestAccessBookingSnapshot | null> {
  const supabase = createPublicAdminClient();
  const { data, error } = await supabase
    .from("bookings")
    .select(
      `
      id, status, check_in, check_out, guest_name, guest_email, guest_phone, guest_id, total_price,
      actual_check_out_at,
      booking_rooms (
        rooms ( name, room_type_definition_id )
      )
    `,
    )
    .eq("tenant_id", tenantId)
    .eq("id", bookingId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) return null;

  type BookedRoom = { name: string; room_type_definition_id?: string | null };
  const roomLabels: string[] = [];
  const roomTypeIds: string[] = [];
  const bookingRooms = data.booking_rooms as { rooms: BookedRoom | BookedRoom[] | null }[] | null;
  for (const row of bookingRooms ?? []) {
    const r = row.rooms;
    const room = Array.isArray(r) ? r[0] : r;
    if (room?.name) roomLabels.push(room.name);
    if (room?.room_type_definition_id) roomTypeIds.push(room.room_type_definition_id);
  }
  // The booked room types' photos from the photo library, each photo once.
  const library = await roomTypePhotosForTenant(tenantId).catch(() => new Map());
  const roomImageUrls = [
    ...new Set(
      roomTypeIds.flatMap((typeId) =>
        (library.get(typeId) ?? []).map((photo: { url: string }) => photo.url),
      ),
    ),
  ];

  let checkedInAt: string | null = null;
  let paymentStatus: GuestAccessBookingSnapshot["paymentStatus"] = null;
  let paymentAmountPaid: number | null = null;
  const checkinResult = await supabase
    .from("checkins")
    .select("checked_in_at, payment_status, payment_amount_paid")
    .eq("tenant_id", tenantId)
    .eq("booking_id", bookingId)
    .not("checked_in_at", "is", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (checkinResult.error) {
    throw new Error(checkinResult.error.message);
  } else if (checkinResult.data?.checked_in_at) {
    checkedInAt = String(checkinResult.data.checked_in_at);
    const ps = checkinResult.data.payment_status;
    if (ps === "paid" || ps === "partial" || ps === "unpaid") {
      paymentStatus = ps;
    }
    if (checkinResult.data.payment_amount_paid != null) {
      paymentAmountPaid = Number(checkinResult.data.payment_amount_paid);
    }
  }

  const totalRaw = data.total_price;
  const totalPrice = totalRaw != null && Number(totalRaw) > 0 ? Number(totalRaw) : null;

  return {
    id: String(data.id),
    guestId: data.guest_id ? String(data.guest_id) : null,
    status: String(data.status),
    checkIn: String(data.check_in),
    checkOut: String(data.check_out),
    guestName: String(data.guest_name),
    guestEmail: data.guest_email ? String(data.guest_email) : null,
    guestPhone: data.guest_phone ? String(data.guest_phone) : null,
    roomLabels,
    roomImageUrls,
    totalPrice,
    checkedInAt,
    paymentStatus,
    paymentAmountPaid,
    checkedOutAt: data.actual_check_out_at ? String(data.actual_check_out_at) : null,
  };
}

/**
 * Emite (sau re-emite) codul de acces pentru o rezervare confirmată.
 * Apelat la confirmare — un cod activ per booking.
 */
export async function issueGuestAccessForBooking(bookingId: string): Promise<string | null> {
  const { tenantId, supabase } = await getGuestAppPublicDb();
  const settings = await getGuestAppSettings();
  if (!settings.enabled) return null;

  const booking = await loadBookingSnapshot(bookingId, tenantId);
  if (!booking || booking.status !== "confirmata") return null;

  const accessCode = generateAccessCode();
  const { error } = await supabase.from("booking_guest_access").upsert(
    withTenantId(tenantId, {
      booking_id: bookingId,
      access_code: accessCode,
      issued_at: new Date().toISOString(),
      revoked_at: null,
    }),
    { onConflict: "booking_id" },
  );

  if (error) {
    if (error.message.includes("booking_guest_access")) return null;
    throw new Error(error.message);
  }

  if (booking.guestId) {
    const { issueLoyaltyRefForGuest } = await import("./loyalty");
    await issueLoyaltyRefForGuest(booking.guestId).catch(() => null);
  }

  return accessCode;
}

/**
 * Rezolvă sesiunea oaspete după cod — fără autentificare staff.
 * Dedupe per request (layout + page) via React cache.
 */
export const resolveGuestAccessByCode = cache(async function resolveGuestAccessByCode(
  rawCode: string,
): Promise<GuestAccessResult> {
  return runInPublicBookingMode(async () => {
    const ip = await getClientIp();
    const rl = await enforceRateLimit(
      `guest-access:${ip}`,
      RATE_LIMIT_GUEST_ACCESS.limit,
      RATE_LIMIT_GUEST_ACCESS.windowMs,
    );
    if (!rl.allowed) {
      return { ok: false, reason: "not_found" };
    }

    const accessCodes = accessCodeCandidates(rawCode);
    if (!accessCodes) return { ok: false, reason: "not_found" };

    const settings = await getGuestAppSettingsPublic();
    if (!settings.enabled) return { ok: false, reason: "disabled" };

    const { tenantId, supabase } = await getGuestAppPublicDb();
    const { data: accessRow, error } = await supabase
      .from("booking_guest_access")
      .select("booking_id, access_code, revoked_at, issued_at")
      .eq("tenant_id", tenantId)
      .in("access_code", accessCodes)
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!accessRow) return { ok: false, reason: "not_found" };
    if (accessRow.revoked_at) return { ok: false, reason: "revoked" };

    const booking = await loadBookingSnapshot(String(accessRow.booking_id), tenantId);
    if (!booking) return { ok: false, reason: "not_found" };

    const statusReason = isGuestAccessBookingStatusValid(booking.status);
    if (statusReason) return { ok: false, reason: statusReason };

    const today = todayIso();
    const earlyAccessDays = 0;
    const opensOn =
      guestAccessOpensOn(booking.checkIn, earlyAccessDays) ??
      accessRow.issued_at?.slice(0, 10) ??
      today;
    const schedule = {
      checkIn: booking.checkIn,
      checkOut: booking.checkOut,
      opensOn,
      closesOn: guestAccessClosesOn(booking.checkOut),
    };
    const dateReason = isGuestAccessDateValid(today, {
      checkIn: booking.checkIn,
      checkOut: booking.checkOut,
      earlyAccessDays,
    });
    if (dateReason) {
      return { ok: false, reason: dateReason, schedule };
    }

    return {
      ok: true,
      accessCode: String(accessRow.access_code),
      booking,
      settings,
    };
  });
});

/** Revocă accesul (ex. anulare rezervare). */
export async function revokeGuestAccessForBooking(bookingId: string): Promise<void> {
  const { tenantId, supabase } = await getGuestAppPublicDb();
  await supabase
    .from("booking_guest_access")
    .update({ revoked_at: new Date().toISOString() })
    .eq("tenant_id", tenantId)
    .eq("booking_id", bookingId)
    .is("revoked_at", null);
}

/** Cod activ pentru o rezervare (null dacă lipsește sau e revocat). */
async function getGuestAccessCodeForBooking(bookingId: string): Promise<string | null> {
  const { tenantId, supabase } = await getGuestAppPublicDb();
  const { data, error } = await supabase
    .from("booking_guest_access")
    .select("access_code, revoked_at")
    .eq("tenant_id", tenantId)
    .eq("booking_id", bookingId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data || data.revoked_at) return null;
  return String(data.access_code);
}

type GuestAccessLinkInfo = {
  accessCode: string;
  url: string;
};

/** Link guest app pentru rezervare confirmată — emite cod dacă lipsește. */
export async function resolveGuestAccessLinkForBooking(
  bookingId: string,
  baseUrl: string,
): Promise<GuestAccessLinkInfo | null> {
  const { buildGuestAppStayUrl } = await import("./url");
  let code = await getGuestAccessCodeForBooking(bookingId);
  if (!code) {
    code = await issueGuestAccessForBooking(bookingId);
  }
  if (!code) return null;
  return {
    accessCode: code,
    url: buildGuestAppStayUrl(baseUrl, code),
  };
}
