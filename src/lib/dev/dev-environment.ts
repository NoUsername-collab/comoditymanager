import { resolveRequestTenant } from "@/lib/tenant/active";

/**
 * What this local server is connected to, for the login page while developing:
 * the Supabase project (the first part of its address, not a secret) and the
 * guesthouse this address opens. Null outside development, so a live site
 * never shows it.
 */
export async function devEnvironmentSummary(): Promise<{
  supabaseProject: string;
  tenant: string | null;
} | null> {
  if (process.env.NODE_ENV !== "development") return null;
  let supabaseProject = "missing NEXT_PUBLIC_SUPABASE_URL";
  try {
    supabaseProject = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").hostname.split(".")[0]!;
  } catch {
    /* keeps the "missing" label */
  }
  const tenant = await resolveRequestTenant().catch(() => null);
  return { supabaseProject, tenant: tenant ? `${tenant.display_name} (${tenant.slug})` : null };
}
