"use server";

import { after } from "next/server";
import { headers } from "next/headers";
import { getLocale, getTranslations } from "next-intl/server";
import { revalidatePath } from "next/cache";
import type { GuestRequestKind } from "@/domain/guest-app/reception-request";
import { resolveGuestAccessByCode } from "@/services/guest-app/access";
import {
  addGuestReceptionRequest,
  saveGuestFeedback,
  saveGuestGreenStayRequest,
  saveGuestPrecheckin,
  type GuestSubmissionResult,
} from "@/services/guest-app/submissions";
import { runInPublicBookingMode } from "@/lib/tenant/scope";
import { cancelGuestOrderByGuest, placeGuestOrder } from "@/services/guest-app/orders";
import { getPropertyCurrency } from "@/services/menu";
import { formatMenuPrice, pickMenuText } from "@/domain/menu/types";
import { enforceRateLimit, getClientIp, RATE_LIMIT_GUEST_STAY_ACTION } from "@/lib/rate-limit";
import {
  guestFeedbackInputSchema,
  guestOrderCancelSchema,
  guestOrderInputSchema,
  guestGreenStayInputSchema,
  guestPrecheckinInputSchema,
  guestReceptionRequestInputSchema,
} from "@/domain/guest-app/stay-action-schemas";

export type GuestStayActionResult = { ok: true } | { ok: false; error: string };

async function assertGuestStayActionRateLimit(): Promise<GuestStayActionResult | null> {
  const ip = await getClientIp();
  const rl = await enforceRateLimit(
    `guest-stay:${ip}`,
    RATE_LIMIT_GUEST_STAY_ACTION.limit,
    RATE_LIMIT_GUEST_STAY_ACTION.windowMs,
  );
  if (!rl.allowed) {
    return { ok: false, error: "rateLimited" };
  }
  return null;
}

function failed(result: Exclude<GuestSubmissionResult, "ok">): GuestStayActionResult {
  return { ok: false, error: result === "failed" ? "generic" : result };
}

async function withGuestSession(accessCode: string) {
  return runInPublicBookingMode(async () => {
    const session = await resolveGuestAccessByCode(accessCode);
    if (!session.ok) {
      return { ok: false as const, error: "guestApp.access.errors.notFound" };
    }
    return { ok: true as const, session };
  });
}

export async function submitGuestPrecheckinAction(input: {
  accessCode: string;
  lastName: string;
  firstName: string;
  phone: string;
  email?: string;
  documentType?: string;
  documentNumber?: string;
  nationalId?: string;
  birthDate?: string;
  nationality?: string;
  notes?: string;
}): Promise<GuestStayActionResult> {
  const rateLimited = await assertGuestStayActionRateLimit();
  if (rateLimited) return rateLimited;

  const parsed = guestPrecheckinInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "validation" };

  const gate = await withGuestSession(parsed.data.accessCode);
  if (!gate.ok) return { ok: false, error: gate.error };

  const {
    lastName,
    firstName,
    phone,
    email,
    documentType,
    documentNumber,
    nationalId,
    birthDate,
    nationality,
    notes,
  } = parsed.data;

  const docType = documentType ?? null;
  const birthDateValue = birthDate?.trim() || null;

  try {
    const result = await saveGuestPrecheckin(gate.session.booking.id, {
      lastName,
      firstName,
      phone,
      email: email?.trim() || null,
      documentType: docType,
      documentNumber: documentNumber?.trim() || null,
      nationalId: nationalId?.trim() || null,
      birthDate: birthDateValue,
      nationality: nationality?.trim() || null,
      notes: notes?.trim() || null,
    });
    if (result !== "ok") return failed(result);

    revalidatePath(`/stay/${gate.session.accessCode}`);
    revalidatePath(`/stay/${gate.session.accessCode}/check-in`);
    return { ok: true };
  } catch {
    return { ok: false, error: "generic" };
  }
}

export async function submitGuestGreenStayAction(input: {
  accessCode: string;
  skipDate: string;
  note?: string;
}): Promise<GuestStayActionResult> {
  const rateLimited = await assertGuestStayActionRateLimit();
  if (rateLimited) return rateLimited;

  const parsed = guestGreenStayInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "validation" };

  const gate = await withGuestSession(parsed.data.accessCode);
  if (!gate.ok) return { ok: false, error: gate.error };

  if (gate.session.settings.content.greenStay?.enabled === false) {
    return { ok: false, error: "disabled" };
  }

  const { skipDate, note } = parsed.data;

  try {
    const result = await saveGuestGreenStayRequest(gate.session.booking.id, {
      skipDate,
      note: note?.trim() || null,
    });
    if (result !== "ok") return failed(result);

    revalidatePath(`/stay/${gate.session.accessCode}`);
    revalidatePath(`/stay/${gate.session.accessCode}/green-stay`);
    return { ok: true };
  } catch {
    return { ok: false, error: "generic" };
  }
}

export async function submitGuestReceptionRequestAction(input: {
  accessCode: string;
  kind?: GuestRequestKind;
  message: string;
}): Promise<GuestStayActionResult> {
  const rateLimited = await assertGuestStayActionRateLimit();
  if (rateLimited) return rateLimited;

  const parsed = guestReceptionRequestInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "validation" };

  const gate = await withGuestSession(parsed.data.accessCode);
  if (!gate.ok) return { ok: false, error: gate.error };

  try {
    const { kind, message } = parsed.data;
    const booking = gate.session.booking;
    const result = await addGuestReceptionRequest(booking.id, kind, message);
    if (result !== "ok") return failed(result);

    revalidatePath(`/stay/${gate.session.accessCode}`);
    revalidatePath(`/stay/${gate.session.accessCode}/services`);
    revalidatePath(`/admin/bookings/${booking.id}`);
    revalidatePath("/admin/cereri");
    // Staff hear of it by email once the guest has their answer; a failed email changes nothing.
    after(() =>
      notifyStaffOfGuestRequest({
        guestName: booking.guestName,
        roomLabels: booking.roomLabels,
        kind,
        message,
      }).catch(() => undefined),
    );
    return { ok: true };
  } catch {
    return { ok: false, error: "generic" };
  }
}

export async function submitGuestFeedbackAction(input: {
  accessCode: string;
  stars: number;
  comment: string;
}): Promise<GuestStayActionResult> {
  const rateLimited = await assertGuestStayActionRateLimit();
  if (rateLimited) return rateLimited;

  const parsed = guestFeedbackInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "validation" };

  const gate = await withGuestSession(parsed.data.accessCode);
  if (!gate.ok) return { ok: false, error: gate.error };

  const { stars, comment } = parsed.data;

  try {
    const result = await saveGuestFeedback(gate.session.booking.id, { stars, comment });
    if (result !== "ok") return failed(result);

    revalidatePath(`/stay/${gate.session.accessCode}`);
    return { ok: true };
  } catch {
    return { ok: false, error: "generic" };
  }
}

async function notifyStaffOfGuestRequest(request: {
  guestName: string;
  roomLabels: string[];
  kind: GuestRequestKind;
  message: string;
}): Promise<void> {
  const [{ requireTenantIdForData }, tenants, { getEmailSettings }, { notifyStaffGuestRequest }] =
    await Promise.all([
      import("@/lib/tenant/guards"),
      import("@/services/tenants"),
      import("@/services/email-settings"),
      import("@/lib/email/notify"),
    ]);
  const tenantId = await requireTenantIdForData();
  const [emails, pensionName, emailSettings, t] = await Promise.all([
    tenants.getTenantNotificationEmails(tenantId),
    tenants.getTenantDisplayName(tenantId),
    getEmailSettings().catch(() => null),
    getTranslations({ locale: "ro", namespace: "admin.pages.guestRequests.kind" }),
  ]);
  if (emails.length === 0) return;
  const { platformSiteUrl } = await import("@/lib/platform/branding");
  const h = await headers();
  const baseUrl = platformSiteUrl(h.get("x-forwarded-host") ?? h.get("host"));
  await Promise.all(
    emails.map((staffEmail) =>
      notifyStaffGuestRequest({
        staffEmail,
        pensionName,
        guestName: request.guestName,
        roomLabels: request.roomLabels,
        kindLabel: t(request.kind),
        message: request.message,
        requestsUrl: `${baseUrl}/admin/cereri`,
        emailSettings: emailSettings ?? undefined,
      }),
    ),
  );
}

export type GuestOrderActionResult =
  | { ok: true }
  | { ok: false; error: string; name?: string; hours?: string };

/** A guest's order from the menu, charged to the room once delivered. */
export async function placeGuestOrderAction(input: {
  accessCode: string;
  lines: Array<{ itemId: string; quantity: number }>;
  note: string;
}): Promise<GuestOrderActionResult> {
  const rateLimited = await assertGuestStayActionRateLimit();
  if (rateLimited) return rateLimited;

  const parsed = guestOrderInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "validation" };

  const gate = await withGuestSession(parsed.data.accessCode);
  if (!gate.ok) return { ok: false, error: gate.error };
  if (gate.session.settings.content.orders?.enabled !== true) {
    return { ok: false, error: "disabled" };
  }

  try {
    const booking = gate.session.booking;
    const result = await placeGuestOrder(booking.id, parsed.data.lines, parsed.data.note);
    if (!result.ok) {
      if (result.error !== "menu") return { ok: false, error: result.error };
      const detail = result.detail;
      const locale = await getLocale();
      const name = "name" in detail ? pickMenuText(detail.name, locale) : undefined;
      const hours = detail.code === "closed" ? `${detail.from}–${detail.until}` : undefined;
      return { ok: false, error: detail.code, name, hours };
    }

    revalidatePath(`/stay/${gate.session.accessCode}`, "layout");
    revalidatePath(`/admin/bookings/${booking.id}`);
    revalidatePath("/admin/cereri");
    const order = result.order;
    after(() =>
      notifyStaffOfGuestOrder({
        guestName: booking.guestName,
        roomLabels: booking.roomLabels,
        lines: order.items.map((line) => ({
          quantity: line.quantity,
          name: pickMenuText(line.name, "ro"),
        })),
        total: order.total,
        note: order.note,
      }).catch(() => undefined),
    );
    return { ok: true };
  } catch {
    return { ok: false, error: "generic" };
  }
}

/** The guest calls an order back while nobody has started on it. */
export async function cancelGuestOrderAction(input: {
  accessCode: string;
  orderId: string;
}): Promise<GuestStayActionResult> {
  const rateLimited = await assertGuestStayActionRateLimit();
  if (rateLimited) return rateLimited;

  const parsed = guestOrderCancelSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "validation" };

  const gate = await withGuestSession(parsed.data.accessCode);
  if (!gate.ok) return { ok: false, error: gate.error };

  try {
    const booking = gate.session.booking;
    const cancelled = await cancelGuestOrderByGuest(booking.id, parsed.data.orderId);
    if (!cancelled) return { ok: false, error: "orderTaken" };
    revalidatePath(`/stay/${gate.session.accessCode}`, "layout");
    revalidatePath("/admin/cereri");
    return { ok: true };
  } catch {
    return { ok: false, error: "generic" };
  }
}

async function notifyStaffOfGuestOrder(order: {
  guestName: string;
  roomLabels: string[];
  lines: Array<{ quantity: number; name: string }>;
  total: number;
  note: string;
}): Promise<void> {
  const [{ requireTenantIdForData }, tenants, { getEmailSettings }, { notifyStaffGuestOrder }] =
    await Promise.all([
      import("@/lib/tenant/guards"),
      import("@/services/tenants"),
      import("@/services/email-settings"),
      import("@/lib/email/notify"),
    ]);
  const tenantId = await requireTenantIdForData();
  const [emails, pensionName, emailSettings, currency] = await Promise.all([
    tenants.getTenantNotificationEmails(tenantId),
    tenants.getTenantDisplayName(tenantId),
    getEmailSettings().catch(() => null),
    getPropertyCurrency(tenantId),
  ]);
  if (emails.length === 0) return;
  const { platformSiteUrl } = await import("@/lib/platform/branding");
  const h = await headers();
  const baseUrl = platformSiteUrl(h.get("x-forwarded-host") ?? h.get("host"));
  const total = formatMenuPrice(Math.round(order.total * 100), currency, "ro");
  await Promise.all(
    emails.map((staffEmail) =>
      notifyStaffGuestOrder({
        staffEmail,
        pensionName,
        guestName: order.guestName,
        roomLabels: order.roomLabels,
        lines: order.lines,
        total,
        note: order.note,
        requestsUrl: `${baseUrl}/admin/cereri`,
        emailSettings: emailSettings ?? undefined,
      }),
    ),
  );
}
