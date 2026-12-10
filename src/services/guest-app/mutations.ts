import type { GuestAppSettingsInputParsed } from "@/domain/settings/schemas/guest-app";
import { DEFAULT_GUEST_APP_SETTINGS } from "@/domain/guest-app/defaults";
import { withTenantId } from "@/lib/tenant/scope";
import { mapGuestAppSettingsRow } from "./map";
import { getGuestAppPublicDb } from "./public-db";
import type { GuestAppSettings } from "@/domain/guest-app/types";

type GuestAppSettingsInput = GuestAppSettingsInputParsed;

/**
 * Saves the guest app settings. Menu ordering is switched in Settings → Restaurant, so
 * when the input does not say it, the stored switch is kept rather than turned off.
 */
export async function upsertGuestAppSettingsImpl(
  tenantId: string,
  input: GuestAppSettingsInput,
): Promise<void> {
  const { supabase } = await getGuestAppPublicDb();
  let content = input.content;
  if (content.orders === undefined) {
    const { data, error: readError } = await supabase
      .from("guest_app_settings")
      .select("content")
      .eq("tenant_id", tenantId)
      .maybeSingle();
    if (readError) throw new Error(readError.message);
    const stored = (data?.content ?? {}) as { orders?: GuestAppSettings["content"]["orders"] };
    if (stored.orders !== undefined) content = { ...content, orders: stored.orders };
  }
  const { error } = await supabase.from("guest_app_settings").upsert(
    withTenantId(tenantId, {
      enabled: input.enabled,
      use_primary_contact: input.usePrimaryContact,
      appearance: input.appearance,
      features: input.features,
      content,
      loyalty: input.loyalty,
    }),
    { onConflict: "tenant_id" },
  );
  if (error) throw new Error(error.message);
}

/** Settings → Restaurant: guests who are in may order from the menu, or not. Changes nothing else. */
export async function setGuestMenuOrdersEnabledImpl(
  tenantId: string,
  enabled: boolean,
): Promise<void> {
  await ensureGuestAppSettingsRow(tenantId);
  const { supabase } = await getGuestAppPublicDb();
  const { data, error: readError } = await supabase
    .from("guest_app_settings")
    .select("content")
    .eq("tenant_id", tenantId)
    .single();
  if (readError) throw new Error(readError.message);
  const content = { ...((data?.content ?? {}) as Record<string, unknown>), orders: { enabled } };
  const { error } = await supabase
    .from("guest_app_settings")
    .update({ content })
    .eq("tenant_id", tenantId);
  if (error) throw new Error(error.message);
}

export async function ensureGuestAppSettingsRow(tenantId: string): Promise<GuestAppSettings> {
  const { supabase } = await getGuestAppPublicDb();
  const { data, error } = await supabase
    .from("guest_app_settings")
    .select("enabled, use_primary_contact, appearance, features, content, loyalty")
    .eq("tenant_id", tenantId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (data) return mapGuestAppSettingsRow(data);

  const defaults = DEFAULT_GUEST_APP_SETTINGS;
  const { error: insError } = await supabase.from("guest_app_settings").insert(
    withTenantId(tenantId, {
      enabled: defaults.enabled,
      use_primary_contact: defaults.usePrimaryContact,
      appearance: defaults.appearance,
      features: defaults.features,
      content: defaults.content,
      loyalty: defaults.loyalty,
    }),
  );
  if (insError) throw new Error(insError.message);
  return defaults;
}

/** Owner/admin: turn guest app on in public schema (what /stay reads). */
export async function enableGuestAppForOwner(tenantId: string): Promise<GuestAppSettings> {
  const current = await ensureGuestAppSettingsRow(tenantId);
  if (current.enabled) return current;

  await upsertGuestAppSettingsImpl(tenantId, {
    enabled: true,
    usePrimaryContact: current.usePrimaryContact,
    appearance: current.appearance,
    features: current.features,
    content: current.content,
    loyalty: current.loyalty,
  });

  return { ...current, enabled: true };
}
