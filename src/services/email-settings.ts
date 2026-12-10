import { cache } from "react";
import { unstable_cache } from "next/cache";
import { createPublicAdminClient } from "@/lib/supabase/admin";
import { CACHE_TAGS, tenantTag } from "@/lib/cache-tags";
import { bustPensionSettingsCache } from "@/lib/cache/revalidate-settings";
import { requireTenantIdForData } from "@/lib/tenant/guards";
import { getTenantScope } from "@/lib/tenant/scope";

export type EmailSettings = {
  email_enabled: boolean;
  email_notify_new_request: boolean;
  email_notify_confirmation: boolean;
  email_notify_cancellation: boolean;
  email_notify_daily_summary: boolean;
  email_notify_guest_request: boolean;
  email_from_name: string | null;
  email_from_address: string | null;
  email_reply_to: string | null;
  email_custom_footer: string | null;
};

export const DEFAULT_EMAIL_SETTINGS: EmailSettings = {
  email_enabled: true,
  email_notify_new_request: true,
  email_notify_confirmation: true,
  email_notify_cancellation: true,
  email_notify_daily_summary: false,
  email_notify_guest_request: true,
  email_from_name: null,
  email_from_address: null,
  email_reply_to: null,
  email_custom_footer: null,
};

const EMAIL_COLUMNS =
  "email_enabled, email_notify_new_request, email_notify_confirmation, email_notify_cancellation, email_notify_daily_summary, email_notify_guest_request, email_from_name, email_from_address, email_reply_to, email_custom_footer";

function mapRow(row: Record<string, unknown>): EmailSettings {
  return {
    email_enabled: row.email_enabled !== false,
    email_notify_new_request: row.email_notify_new_request !== false,
    email_notify_confirmation: row.email_notify_confirmation !== false,
    email_notify_cancellation: row.email_notify_cancellation !== false,
    email_notify_daily_summary: row.email_notify_daily_summary === true,
    email_notify_guest_request: row.email_notify_guest_request !== false,
    email_from_name: typeof row.email_from_name === "string" ? row.email_from_name : null,
    email_from_address: typeof row.email_from_address === "string" ? row.email_from_address : null,
    email_reply_to: typeof row.email_reply_to === "string" ? row.email_reply_to : null,
    email_custom_footer:
      typeof row.email_custom_footer === "string" ? row.email_custom_footer : null,
  };
}

async function getEmailSettingsUncached(tenantId: string): Promise<EmailSettings> {
  const supabase = createPublicAdminClient();
  const result = await supabase
    .from("pension_settings")
    .select(EMAIL_COLUMNS)
    .eq("tenant_id", tenantId)
    .maybeSingle();

  if (result.error) {
    if (result.error.message.includes("email_enabled")) {
      return DEFAULT_EMAIL_SETTINGS;
    }
    throw new Error(result.error.message);
  }

  if (!result.data) return DEFAULT_EMAIL_SETTINGS;
  return mapRow(result.data);
}

const getCachedEmailSettings = (tenantId: string) =>
  unstable_cache(() => getEmailSettingsUncached(tenantId), ["email-settings", tenantId], {
    tags: [
      CACHE_TAGS.pensionSettings,
      tenantTag(tenantId, CACHE_TAGS.pensionSettings),
      `tenant-${tenantId}-settings`,
    ],
    revalidate: 300,
  });

const loadEmailSettings = cache((tenantId: string) => getCachedEmailSettings(tenantId)());

export async function getEmailSettings(): Promise<EmailSettings> {
  const tenantId = await requireTenantIdForData();
  return loadEmailSettings(tenantId);
}

/** Cron / platform jobs — explicit tenant, no request context. */
export async function getEmailSettingsForTenant(tenantId: string): Promise<EmailSettings> {
  return getEmailSettingsUncached(tenantId);
}

export async function updateEmailSettings(input: Partial<EmailSettings>): Promise<void> {
  const { tenantId, supabase } = await getTenantScope();

  const update: Record<string, unknown> = {};
  if (input.email_enabled !== undefined) update.email_enabled = input.email_enabled;
  if (input.email_notify_new_request !== undefined)
    update.email_notify_new_request = input.email_notify_new_request;
  if (input.email_notify_confirmation !== undefined)
    update.email_notify_confirmation = input.email_notify_confirmation;
  if (input.email_notify_cancellation !== undefined)
    update.email_notify_cancellation = input.email_notify_cancellation;
  if (input.email_notify_daily_summary !== undefined)
    update.email_notify_daily_summary = input.email_notify_daily_summary;
  if (input.email_notify_guest_request !== undefined)
    update.email_notify_guest_request = input.email_notify_guest_request;
  if (input.email_from_name !== undefined) update.email_from_name = input.email_from_name || null;
  if (input.email_from_address !== undefined)
    update.email_from_address = input.email_from_address || null;
  if (input.email_reply_to !== undefined) update.email_reply_to = input.email_reply_to || null;
  if (input.email_custom_footer !== undefined)
    update.email_custom_footer = input.email_custom_footer || null;

  const { error } = await supabase
    .from("pension_settings")
    .update(update)
    .eq("tenant_id", tenantId);

  if (error) throw new Error(error.message);

  bustPensionSettingsCache(tenantId);
}
