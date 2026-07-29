import "server-only";

import { createClient } from "@supabase/supabase-js";

import { getServerEnv, requireEnv } from "@/lib/config/env";

export const PRIVACY_EXPORT_BUCKET = "privacy-exports";
const MAX_EXPORT_BYTES = 10 * 1024 * 1024;

export interface PrivacyArtifactStore {
  configured(): boolean;
  uploadImmutable(input: { path: string; bytes: Uint8Array }): Promise<void>;
  download(input: { path: string }): Promise<Uint8Array>;
  remove(input: { paths: string[] }): Promise<void>;
}

export class PrivacyArtifactStorageError extends Error {
  constructor(public readonly code:
    | "PRIVACY_STORAGE_NOT_CONFIGURED"
    | "PRIVACY_STORAGE_OBJECT_EXISTS"
    | "PRIVACY_STORAGE_OBJECT_NOT_FOUND"
    | "PRIVACY_STORAGE_UNAVAILABLE") {
    super(code);
  }
}

function serviceClient() {
  return createClient(
    requireEnv("NEXT_PUBLIC_SUPABASE_URL"),
    requireEnv("SUPABASE_SERVICE_ROLE_KEY"),
    {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { headers: { "x-application-name": "coordinate-studio-privacy" } },
    },
  );
}

function missing(error: { message?: string; statusCode?: string }) {
  return error.statusCode === "404" || error.message?.toLowerCase().includes("not found");
}

export const supabasePrivacyArtifactStore: PrivacyArtifactStore = {
  configured() {
    const env = getServerEnv();
    return Boolean(env.NEXT_PUBLIC_SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY);
  },
  async uploadImmutable(input) {
    if (!this.configured()) throw new PrivacyArtifactStorageError("PRIVACY_STORAGE_NOT_CONFIGURED");
    if (input.bytes.byteLength > MAX_EXPORT_BYTES) {
      throw new PrivacyArtifactStorageError("PRIVACY_STORAGE_UNAVAILABLE");
    }
    const { error } = await serviceClient().storage.from(PRIVACY_EXPORT_BUCKET).upload(
      input.path,
      input.bytes,
      {
        cacheControl: "0",
        contentType: "application/json",
        upsert: false,
      },
    );
    if (!error) return;
    if (error.statusCode === "409" || error.message.toLowerCase().includes("already exists")) {
      throw new PrivacyArtifactStorageError("PRIVACY_STORAGE_OBJECT_EXISTS");
    }
    throw new PrivacyArtifactStorageError("PRIVACY_STORAGE_UNAVAILABLE");
  },
  async download(input) {
    if (!this.configured()) throw new PrivacyArtifactStorageError("PRIVACY_STORAGE_NOT_CONFIGURED");
    const { data, error } = await serviceClient().storage.from(PRIVACY_EXPORT_BUCKET).download(input.path);
    if (error || !data) {
      if (error && missing(error)) throw new PrivacyArtifactStorageError("PRIVACY_STORAGE_OBJECT_NOT_FOUND");
      throw new PrivacyArtifactStorageError("PRIVACY_STORAGE_UNAVAILABLE");
    }
    return new Uint8Array(await data.arrayBuffer());
  },
  async remove(input) {
    if (!this.configured()) throw new PrivacyArtifactStorageError("PRIVACY_STORAGE_NOT_CONFIGURED");
    for (let offset = 0; offset < input.paths.length; offset += 1_000) {
      const { error } = await serviceClient().storage
        .from(PRIVACY_EXPORT_BUCKET)
        .remove(input.paths.slice(offset, offset + 1_000));
      if (error) throw new PrivacyArtifactStorageError("PRIVACY_STORAGE_UNAVAILABLE");
    }
  },
};
