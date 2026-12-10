import { createPublicAdminClient } from "@/lib/supabase/admin";

/**
 * One cheap read to see whether the database answers and how fast.
 * "error" means it answered with an error; a thrown error means it could not be reached.
 */
export async function probeDatabase(): Promise<{ answered: "ok" | "error"; latencyMs: number }> {
  const supabase = createPublicAdminClient();
  const started = Date.now();
  // cross-tenant health probe — only checks that the table answers, no tenant data is used
  const { error } = await supabase.from("pension_settings").select("id").limit(1).maybeSingle();
  return { answered: error ? "error" : "ok", latencyMs: Date.now() - started };
}
