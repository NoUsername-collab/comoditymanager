import { sendEmail, type EmailResult } from "@/lib/email/provider";
import { sendTenantEmail } from "@/services/email-send";
import {
  newBookingRequestToOwner,
  bookingConfirmedToGuest,
  bookingCancelledToGuest,
  guestAppLinkToGuest,
  dailySummaryToOwner,
  guestOrderToStaff,
  guestRequestToStaff,
} from "@/lib/email/templates";
import type { EmailSettings } from "@/services/email-settings";
import { getEmailSettings } from "@/services/email-settings";
import {
  resolveTransactionalEmailIdentity,
  resolveTransactionalEmailIdentityForTenant,
  type TransactionalEmailIdentity,
} from "@/services/email-identity";
import { requireTenantIdForData } from "@/lib/tenant/guards";
import { getTenantById } from "@/services/tenants";
import { DEFAULT_CHECK_IN_TIME, DEFAULT_CHECK_OUT_TIME } from "@/lib/constants";
import { getPlanConfig } from "@/core/config/plans";
import { planAllowsEmailKind, type TenantEmailKind } from "@/domain/email/plan-email-scope";

type EmailNotifyFlag =
  | "email_notify_new_request"
  | "email_notify_confirmation"
  | "email_notify_cancellation"
  | "email_notify_daily_summary"
  | "email_notify_guest_request";

/** Load tenant email settings; null when load fails (callers still send — legacy behavior). */
export async function loadEmailSettingsSafe(): Promise<EmailSettings | null> {
  return getEmailSettings().catch(() => null);
}

/** True when a notification should be sent given loaded settings. */
export function shouldSendEmailNotification(
  settings: EmailSettings | null | undefined,
  flag?: EmailNotifyFlag,
): boolean {
  if (!settings) return true;
  if (!settings.email_enabled) return false;
  if (flag && !settings[flag]) return false;
  return true;
}

function logEmailResult(context: string, result: EmailResult): void {
  if (!result.success) {
    console.error(`[EMAIL-FAIL] ${context}: ${result.error}`);
  }
}

function pickReplyTo(
  identity: TransactionalEmailIdentity,
  ...candidates: Array<string | null | undefined>
): string | undefined {
  for (const value of candidates) {
    const trimmed = value?.trim();
    if (trimmed) return trimmed;
  }
  return identity.defaultReplyTo ?? undefined;
}

async function loadIdentity() {
  return resolveTransactionalEmailIdentity();
}

async function sendForCurrentTenant(
  message: Parameters<typeof sendEmail>[0],
  kind: TenantEmailKind,
) {
  const tenantId = await requireTenantIdForData();
  const tenant = await getTenantById(tenantId);
  if (!tenant) return sendEmail(message);
  if (!planAllowsEmailKind(getPlanConfig(tenant.plan_id).emailScope, kind)) {
    return { success: true as const, messageId: "skipped-plan-email" };
  }
  return sendTenantEmail(tenantId, tenant.slug, message, {
    countsTowardCap: kind !== "staff",
  });
}

export async function notifyOwnerNewRequest(data: {
  ownerEmail: string;
  pensionName: string;
  guestName: string;
  guestEmail: string;
  guestPhone: string | null;
  checkIn: string;
  checkOut: string;
  adults: number;
  children: number;
  rooms: string[];
  bookingId: string;
  baseUrl: string;
  emailSettings?: EmailSettings;
}): Promise<void> {
  if (!shouldSendEmailNotification(data.emailSettings, "email_notify_new_request")) {
    return;
  }
  try {
    const identity = await loadIdentity();
    const template = newBookingRequestToOwner({
      pensionName: data.pensionName,
      guestName: data.guestName,
      guestEmail: data.guestEmail,
      guestPhone: data.guestPhone,
      checkIn: data.checkIn,
      checkOut: data.checkOut,
      adults: data.adults,
      children: data.children,
      rooms: data.rooms,
      adminUrl: `${data.baseUrl}/admin/bookings/${data.bookingId}`,
    });

    const result = await sendForCurrentTenant(
      {
        from: identity.fromAddress,
        to: data.ownerEmail,
        subject: template.subject,
        html: template.html,
        text: template.text,
        replyTo: pickReplyTo(identity, data.emailSettings?.email_reply_to, data.guestEmail),
      },
      "staff",
    );

    logEmailResult("notifyOwnerNewRequest", result);
  } catch (error) {
    console.error("[EMAIL-CRASH] notifyOwnerNewRequest:", error);
  }
}

export async function notifyGuestConfirmed(data: {
  guestEmail: string;
  pensionName: string;
  guestName: string;
  checkIn: string;
  checkOut: string;
  rooms: string[];
  totalPrice: number;
  currency?: string;
  checkInTime?: string;
  checkOutTime?: string;
  guestAppUrl?: string;
  emailSettings?: EmailSettings;
}): Promise<void> {
  if (!shouldSendEmailNotification(data.emailSettings, "email_notify_confirmation")) {
    return;
  }
  try {
    const identity = await loadIdentity();
    const template = bookingConfirmedToGuest({
      pensionName: data.pensionName,
      guestName: data.guestName,
      checkIn: data.checkIn,
      checkOut: data.checkOut,
      rooms: data.rooms,
      totalPrice: data.totalPrice,
      currency: data.currency ?? "RON",
      checkInTime: data.checkInTime ?? DEFAULT_CHECK_IN_TIME,
      checkOutTime: data.checkOutTime ?? DEFAULT_CHECK_OUT_TIME,
      guestAppUrl: data.guestAppUrl,
    });

    const result = await sendForCurrentTenant(
      {
        from: identity.fromAddress,
        to: data.guestEmail,
        subject: template.subject,
        html: template.html,
        text: template.text,
        replyTo: pickReplyTo(identity, data.emailSettings?.email_reply_to),
      },
      "confirmation",
    );

    logEmailResult("notifyGuestConfirmed", result);
  } catch (error) {
    console.error("[EMAIL-CRASH] notifyGuestConfirmed:", error);
  }
}

export async function notifyGuestAppLink(data: {
  guestEmail: string;
  pensionName: string;
  guestName: string;
  checkIn: string;
  checkOut: string;
  guestAppUrl: string;
  checkInTime?: string;
  checkOutTime?: string;
  emailSettings?: EmailSettings;
}): Promise<void> {
  if (!shouldSendEmailNotification(data.emailSettings)) {
    return;
  }
  try {
    const identity = await loadIdentity();
    const template = guestAppLinkToGuest({
      pensionName: data.pensionName,
      guestName: data.guestName,
      checkIn: data.checkIn,
      checkOut: data.checkOut,
      guestAppUrl: data.guestAppUrl,
      checkInTime: data.checkInTime,
      checkOutTime: data.checkOutTime,
    });

    const result = await sendForCurrentTenant(
      {
        from: identity.fromAddress,
        to: data.guestEmail,
        subject: template.subject,
        html: template.html,
        text: template.text,
        replyTo: pickReplyTo(identity, data.emailSettings?.email_reply_to),
      },
      "stay",
    );

    logEmailResult("notifyGuestAppLink", result);
  } catch (error) {
    console.error("[EMAIL-CRASH] notifyGuestAppLink:", error);
  }
}

export async function notifyGuestCancelled(data: {
  guestEmail: string;
  pensionName: string;
  guestName: string;
  checkIn: string;
  checkOut: string;
  reason?: string;
  emailSettings?: EmailSettings;
}): Promise<void> {
  if (!shouldSendEmailNotification(data.emailSettings, "email_notify_cancellation")) {
    return;
  }
  try {
    const identity = await loadIdentity();
    const template = bookingCancelledToGuest({
      pensionName: data.pensionName,
      guestName: data.guestName,
      checkIn: data.checkIn,
      checkOut: data.checkOut,
      reason: data.reason,
    });

    const result = await sendForCurrentTenant(
      {
        from: identity.fromAddress,
        to: data.guestEmail,
        subject: template.subject,
        html: template.html,
        text: template.text,
        replyTo: pickReplyTo(identity, data.emailSettings?.email_reply_to),
      },
      "stay",
    );

    logEmailResult("notifyGuestCancelled", result);
  } catch (error) {
    console.error("[EMAIL-CRASH] notifyGuestCancelled:", error);
  }
}

export async function notifyOwnerDailySummary(data: {
  tenantId: string;
  ownerEmail: string;
  summary: {
    pensionName: string;
    date: string;
    checkInsToday: { guestName: string; rooms: string[] }[];
    checkOutsToday: { guestName: string; rooms: string[] }[];
    pendingRequests: number;
    occupancyPercent: number;
  };
  emailSettings: EmailSettings;
}): Promise<void> {
  if (!shouldSendEmailNotification(data.emailSettings, "email_notify_daily_summary")) {
    return;
  }
  try {
    const [identity, tenant] = await Promise.all([
      resolveTransactionalEmailIdentityForTenant(data.tenantId),
      getTenantById(data.tenantId),
    ]);
    const template = dailySummaryToOwner(data.summary);
    if (tenant && !planAllowsEmailKind(getPlanConfig(tenant.plan_id).emailScope, "stay")) {
      return;
    }

    const result = tenant
      ? await sendTenantEmail(data.tenantId, tenant.slug, {
          from: identity.fromAddress,
          to: data.ownerEmail,
          subject: template.subject,
          html: template.html,
          text: template.text,
          replyTo: pickReplyTo(identity, data.emailSettings.email_reply_to),
        })
      : await sendEmail({
          from: identity.fromAddress,
          to: data.ownerEmail,
          subject: template.subject,
          html: template.html,
          text: template.text,
          replyTo: pickReplyTo(identity, data.emailSettings.email_reply_to),
        });

    logEmailResult("notifyOwnerDailySummary", result);
  } catch (error) {
    console.error("[EMAIL-CRASH] notifyOwnerDailySummary:", error);
  }
}

/** Tells staff a guest sent a request from the guest app (unless the property turned it off). */
export async function notifyStaffGuestOrder(data: {
  staffEmail: string;
  pensionName: string;
  guestName: string;
  roomLabels: string[];
  lines: Array<{ quantity: number; name: string }>;
  total: string;
  note: string;
  requestsUrl: string;
  emailSettings?: EmailSettings;
}): Promise<void> {
  // Orders come from the same place as requests and are told of by the same setting.
  if (!shouldSendEmailNotification(data.emailSettings, "email_notify_guest_request")) return;
  try {
    const identity = await loadIdentity();
    const template = guestOrderToStaff(data);
    const result = await sendForCurrentTenant(
      {
        from: identity.fromAddress,
        to: data.staffEmail,
        subject: template.subject,
        html: template.html,
        text: template.text,
        replyTo: pickReplyTo(identity, data.emailSettings?.email_reply_to),
      },
      "staff",
    );
    logEmailResult("notifyStaffGuestOrder", result);
  } catch (error) {
    console.error("[EMAIL-CRASH] notifyStaffGuestOrder:", error);
  }
}

export async function notifyStaffGuestRequest(data: {
  staffEmail: string;
  pensionName: string;
  guestName: string;
  roomLabels: string[];
  kindLabel: string;
  message: string;
  requestsUrl: string;
  emailSettings?: EmailSettings;
}): Promise<void> {
  if (!shouldSendEmailNotification(data.emailSettings, "email_notify_guest_request")) return;
  try {
    const identity = await loadIdentity();
    const template = guestRequestToStaff({
      pensionName: data.pensionName,
      guestName: data.guestName,
      roomLabels: data.roomLabels,
      kindLabel: data.kindLabel,
      message: data.message,
      requestsUrl: data.requestsUrl,
    });
    const result = await sendForCurrentTenant(
      {
        from: identity.fromAddress,
        to: data.staffEmail,
        subject: template.subject,
        html: template.html,
        text: template.text,
        replyTo: pickReplyTo(identity, data.emailSettings?.email_reply_to),
      },
      "staff",
    );
    logEmailResult("notifyStaffGuestRequest", result);
  } catch (error) {
    console.error("[EMAIL-CRASH] notifyStaffGuestRequest:", error);
  }
}
