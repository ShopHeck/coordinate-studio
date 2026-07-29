import assert from "node:assert/strict";

import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });
config({ quiet: true });

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) throw new Error("Supabase URL and server key are required for the storage smoke test.");

const { PRODUCTION_EXPORT_BUCKET, supabaseProductionFileStore } = await import("@/lib/integrations/storage/production-files");
const path = `live-acceptance/${crypto.randomUUID()}.svg`;
const bytes = new TextEncoder().encode(
  '<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" width="1mm" height="1mm" viewBox="0 0 1 1"><path d="M0 0L1 1"/></svg>',
);
const admin = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});

try {
  assert.equal(supabaseProductionFileStore.configured(), true);
  await supabaseProductionFileStore.uploadImmutable({
    bucket: PRODUCTION_EXPORT_BUCKET,
    path,
    bytes,
    contentType: "image/svg+xml",
  });
  const downloaded = await supabaseProductionFileStore.download({ bucket: PRODUCTION_EXPORT_BUCKET, path });
  assert.deepEqual(downloaded, bytes);
  console.log("Sprint 5 private Supabase Storage upload/download passed.");
} finally {
  const { error } = await admin.storage.from(PRODUCTION_EXPORT_BUCKET).remove([path]);
  if (error) throw error;
}

