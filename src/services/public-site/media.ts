import {
  PUBLIC_SITE_MEDIA_BUCKET,
  PUBLIC_SITE_MEDIA_MAX_BYTES,
  isPublicSiteTenantId,
  publicSiteObjectPath,
  validatePublicSiteUpload,
  type PublicSiteMediaKind,
} from "@/domain/public-site/media";
import { stripImageMetadata } from "@/domain/public-site/image-metadata";
import { createPublicAdminClient } from "@/lib/supabase/admin";

type PublicSiteMediaUploadError = "kind" | "empty" | "tooLarge" | "type" | "tenant" | "storage";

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

  // The file goes public: no GPS position, phone or date read from it, only the pixels.
  const clean = stripImageMetadata(args.bytes, validated.mime);
  if (!clean) {
    return { ok: false, reason: "type" };
  }

  const supabase = createPublicAdminClient();
  await ensurePublicSiteMediaBucket(supabase);

  const fileId = crypto.randomUUID();
  const path = publicSiteObjectPath(args.tenantId, validated.kind, fileId, validated.ext);

  const { error } = await supabase.storage.from(PUBLIC_SITE_MEDIA_BUCKET).upload(path, clean, {
    contentType: validated.mime,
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
