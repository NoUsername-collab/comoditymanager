import {
  PUBLIC_SITE_MEDIA_BUCKET,
  PUBLIC_SITE_MEDIA_MAX_BYTES,
  isPublicSiteTenantId,
  publicSiteObjectPath,
  validatePublicSiteUpload,
  type PublicSiteMediaKind,
} from "@/domain/public-site/media";
import { getPlanConfig } from "@/core/config/plans";
import { createPublicAdminClient } from "@/lib/supabase/admin";
import { prepareImageForWeb } from "@/services/public-site/image-prepare";

type PublicSiteMediaUploadError =
  | "kind"
  | "empty"
  | "tooLarge"
  | "type"
  | "tenant"
  | "storage"
  /** The plan's room for public-site files is full. */
  | "quota";

const MB = 1024 * 1024;

/** What the property's plan allows and what its files already take, in bytes. */
async function mediaRoom(
  supabase: ReturnType<typeof createPublicAdminClient>,
  tenantId: string,
): Promise<{ usedBytes: number; maxBytes: number } | null> {
  const [tenant, usage] = await Promise.all([
    supabase.from("tenants").select("plan_id").eq("id", tenantId).maybeSingle(),
    supabase.rpc("public_site_media_usage", { p_tenant_id: tenantId }).single(),
  ]);
  if (tenant.error || !tenant.data || usage.error || !usage.data) return null;
  const plan = getPlanConfig(String(tenant.data.plan_id ?? "free"));
  return {
    usedBytes: Number((usage.data as { bytes: number | string }).bytes),
    maxBytes: plan.maxMediaMb * MB,
  };
}

type PublicSiteMediaUploadResult =
  { ok: true; url: string; path: string } | { ok: false; reason: PublicSiteMediaUploadError };

async function ensurePublicSiteMediaBucket(
  supabase: ReturnType<typeof createPublicAdminClient>,
): Promise<void> {
  await supabase.storage
    .createBucket(PUBLIC_SITE_MEDIA_BUCKET, {
      public: true,
      fileSizeLimit: PUBLIC_SITE_MEDIA_MAX_BYTES,
      allowedMimeTypes: ["image/jpeg", "image/png", "image/webp"],
    })
    .catch(() => {});
}

export async function uploadPublicSiteImage(args: {
  tenantId: string;
  kind: string;
  bytes: Uint8Array;
}): Promise<PublicSiteMediaUploadResult> {
  if (!isPublicSiteTenantId(args.tenantId)) {
    return { ok: false, reason: "tenant" };
  }

  const validated = validatePublicSiteUpload({
    kind: args.kind,
    bytes: args.bytes,
  });
  if (!validated.ok) {
    return { ok: false, reason: validated.reason };
  }

  // The file goes public and is stored for good: shrunk to what a website
  // needs, and without GPS position, phone or date, only the pixels.
  const image = await prepareImageForWeb(args.bytes, validated.mime);
  if (!image) {
    return { ok: false, reason: "type" };
  }

  const supabase = createPublicAdminClient();
  const room = await mediaRoom(supabase, args.tenantId);
  if (!room) {
    return { ok: false, reason: "storage" };
  }
  if (room.usedBytes + image.bytes.byteLength > room.maxBytes) {
    return { ok: false, reason: "quota" };
  }

  await ensurePublicSiteMediaBucket(supabase);

  const fileId = crypto.randomUUID();
  const path = publicSiteObjectPath(args.tenantId, validated.kind, fileId, image.ext);

  const { error } = await supabase.storage
    .from(PUBLIC_SITE_MEDIA_BUCKET)
    .upload(path, image.bytes, {
      contentType: image.mime,
      cacheControl: "31536000",
      upsert: false,
    });

  if (error) {
    return { ok: false, reason: "storage" };
  }

  const { data } = supabase.storage.from(PUBLIC_SITE_MEDIA_BUCKET).getPublicUrl(path);

  return { ok: true, url: data.publicUrl, path };
}

export type { PublicSiteMediaKind };
