"use server";

import { revalidatePath, updateTag } from "next/cache";
import { getTranslations } from "next-intl/server";
import { requireStaffPermission } from "@/lib/auth/require-staff";
import { CACHE_TAGS, tenantTag } from "@/lib/cache-tags";
import { parseMenu } from "@/domain/menu/schema";

export type SaveMenuActionResult =
  { ok: true } | { ok: false; error: string; path?: (string | number)[] };

/** Saves the whole menu from the editor; a refusal says what and where. */
export async function saveMenuAction(raw: unknown): Promise<SaveMenuActionResult> {
  const [t, tServer] = await Promise.all([
    getTranslations("admin.pages.settings.menu.errors"),
    getTranslations("admin.serverActions"),
  ]);
  try {
    await requireStaffPermission("pension_settings");
  } catch {
    return { ok: false, error: tServer("roleForbidden") };
  }

  const parsed = parseMenu(raw);
  if (!parsed.ok) return { ok: false, error: t(parsed.error), path: parsed.path };

  const { saveMenu } = await import("@/services/menu");
  const saved = await saveMenu(parsed.menu).catch(() => ({
    ok: false as const,
    reason: "failed" as const,
  }));
  if (!saved.ok) return { ok: false, error: t(saved.reason === "photo" ? "photo" : "failed") };

  // The guest app reads the menu from its cache; it reads it fresh after a save.
  updateTag(CACHE_TAGS.menu);
  updateTag(tenantTag(saved.tenantId, CACHE_TAGS.menu));
  revalidatePath("/admin/settings/restaurant");
  return { ok: true };
}
