import { createPublicAdminClient } from "@/lib/supabase/admin";

/**
 * Data steps of a guesthouse signing up. Signing up happens before any tenant exists, so
 * these use the service-role client.
 */

/** Throws when the database is not configured (missing URL or service key). */
export function assertSignupConfigured(): void {
  createPublicAdminClient();
}

/** The owner's sign-in account, confirmed at once (the email is checked by signing in). */
export async function createOwnerAccount(
  email: string,
  password: string,
): Promise<{ userId: string } | { error: string }> {
  const { data, error } = await createPublicAdminClient().auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    app_metadata: { role: "owner" },
  });
  if (error || !data.user) return { error: error?.message ?? "auth failed" };
  return { userId: data.user.id };
}

/** Removes an owner account whose guesthouse could not be created. Never throws. */
export async function deleteOwnerAccount(userId: string): Promise<void> {
  await createPublicAdminClient()
    .auth.admin.deleteUser(userId)
    .catch(() => {});
}

/** Cross-tenant by design: a slug must be free across the whole platform. */
export async function isTenantSlugTaken(slug: string): Promise<boolean> {
  const { data } = await createPublicAdminClient()
    .from("tenants")
    .select("id")
    .eq("slug", slug)
    .maybeSingle();
  return !!data;
}

/**
 * Whether the email may own a new guesthouse:
 * - "login_required": it already owns one and should sign in instead;
 * - "stale_owner_row": an owner row without a working account blocks it;
 * - "available": it may sign up.
 */
export type OwnerEmailStatus = "available" | "login_required" | "stale_owner_row";

export async function checkOwnerEmailForSignup(email: string): Promise<OwnerEmailStatus> {
  const { data, error } = await createPublicAdminClient().rpc("check_owner_email_for_signup", {
    p_email: email,
  });
  if (!error) {
    return data === "login_required" || data === "stale_owner_row" ? data : "available";
  }
  // Without the function (database behind the code), any owner row with this email blocks it.
  const { data: owner } = await createPublicAdminClient()
    .from("tenant_members")
    .select("id")
    .eq("email", email)
    .eq("role", "owner")
    .maybeSingle();
  return owner ? "login_required" : "available";
}

export type OnboardTenantInput = {
  slug: string;
  displayName: string;
  ownerId: string;
  ownerEmail: string;
  locale: string;
  country: string;
  timezone: string;
  platformDomain: string | null;
};

/** Creates the guesthouse, its settings and the owner's membership in one transaction. */
export async function onboardNewTenant(
  input: OnboardTenantInput,
): Promise<{ tenantId: string } | { error: string }> {
  const { data, error } = await createPublicAdminClient().rpc("onboard_new_tenant", {
    p_slug: input.slug,
    p_display_name: input.displayName,
    p_owner_id: input.ownerId,
    p_owner_email: input.ownerEmail,
    p_locale: input.locale,
    p_country: input.country,
    p_timezone: input.timezone,
    p_platform_domain: input.platformDomain,
  });
  if (error || !data) return { error: error?.message ?? "empty tenant id" };
  return { tenantId: String(data) };
}

/** Whether the new owner can sign in to the guesthouse just created. */
export async function hasActiveOwnerMembership(
  tenantId: string,
  userId: string,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const { data, error } = await createPublicAdminClient()
    .from("tenant_members")
    .select("id")
    .eq("tenant_id", tenantId)
    .eq("user_id", userId)
    .eq("role", "owner")
    .eq("is_active", true)
    .maybeSingle();
  if (error) return { ok: false, reason: error.message };
  return data ? { ok: true } : { ok: false, reason: "no row" };
}
