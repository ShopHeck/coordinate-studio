import assert from "node:assert/strict";

import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });
config({ quiet: true });

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) {
  throw new Error("Supabase URL and server key are required for the privacy storage smoke test.");
}

const {
  PRIVACY_EXPORT_BUCKET,
  supabasePrivacyArtifactStore,
} = await import("@/lib/integrations/storage/privacy-artifacts");
const {
  removeStorefrontMedia,
  STOREFRONT_MEDIA_BUCKET,
} = await import("@/lib/integrations/storage/storefront-media");

const admin = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});
const runId = crypto.randomUUID();
const artifactPath = `live-acceptance/${runId}.json`;
const mediaPath = `live-acceptance/${runId}.png`;
const artifactBytes = new TextEncoder().encode('{"schemaVersion":1,"fixture":true}\n');
const pngBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);

try {
  await supabasePrivacyArtifactStore.uploadImmutable({
    path: artifactPath,
    bytes: artifactBytes,
  });
  assert.deepEqual(
    await supabasePrivacyArtifactStore.download({ path: artifactPath }),
    artifactBytes,
  );
  await supabasePrivacyArtifactStore.remove({ paths: [artifactPath] });
  const removedArtifact = await admin.storage.from(PRIVACY_EXPORT_BUCKET).download(artifactPath);
  assert.ok(removedArtifact.error);

  const { error: bucketError } = await admin.storage.createBucket(STOREFRONT_MEDIA_BUCKET, {
    public: true,
    fileSizeLimit: 10 * 1024 * 1024,
    allowedMimeTypes: ["image/jpeg", "image/png", "image/webp", "image/avif"],
  });
  if (bucketError && !bucketError.message.toLowerCase().includes("already exists")) {
    throw bucketError;
  }
  const { error: uploadError } = await admin.storage
    .from(STOREFRONT_MEDIA_BUCKET)
    .upload(mediaPath, pngBytes, { contentType: "image/png", upsert: false });
  if (uploadError) throw uploadError;
  await removeStorefrontMedia([mediaPath]);
  const removedMedia = await admin.storage.from(STOREFRONT_MEDIA_BUCKET).download(mediaPath);
  assert.ok(removedMedia.error);

  console.log(JSON.stringify({
    privateArtifactUploadDownloadDelete: true,
    mirroredMediaStorageApiDelete: true,
  }));
} finally {
  await admin.storage.from(PRIVACY_EXPORT_BUCKET).remove([artifactPath]);
  await admin.storage.from(STOREFRONT_MEDIA_BUCKET).remove([mediaPath]);
}
