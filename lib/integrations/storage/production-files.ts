import "server-only";

import { createClient } from "@supabase/supabase-js";

import { getServerEnv, requireEnv } from "@/lib/config/env";

export const PRODUCTION_EXPORT_BUCKET = "production-exports";

export interface ProductionFileStore {
  configured(): boolean;
  uploadImmutable(input: {
    bucket: string;
    path: string;
    bytes: Uint8Array;
    contentType: string;
  }): Promise<void>;
  download(input: { bucket: string; path: string }): Promise<Uint8Array>;
}

export interface DeletableProductionFileStore extends ProductionFileStore {
  remove(input: { bucket: string; paths: string[] }): Promise<void>;
}

export class ProductionStorageError extends Error {
  constructor(public readonly code:
    | "PRODUCTION_STORAGE_NOT_CONFIGURED"
    | "PRODUCTION_STORAGE_OBJECT_EXISTS"
    | "PRODUCTION_STORAGE_OBJECT_NOT_FOUND"
    | "PRODUCTION_STORAGE_UNAVAILABLE") {
    super(code);
  }
}

function serviceClient() {
  return createClient(
    requireEnv("NEXT_PUBLIC_SUPABASE_URL"),
    requireEnv("SUPABASE_SERVICE_ROLE_KEY"),
    {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { headers: { "x-application-name": "coordinate-studio-production" } },
    },
  );
}

function isObjectExists(error: { message?: string; statusCode?: string }) {
  return error.statusCode === "409" || error.message?.toLowerCase().includes("already exists");
}

function isObjectMissing(error: { message?: string; statusCode?: string }) {
  return error.statusCode === "404" || error.message?.toLowerCase().includes("not found");
}

export const supabaseProductionFileStore: DeletableProductionFileStore = {
  configured() {
    const env = getServerEnv();
    return Boolean(env.NEXT_PUBLIC_SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY);
  },
  async uploadImmutable(input) {
    if (!this.configured()) throw new ProductionStorageError("PRODUCTION_STORAGE_NOT_CONFIGURED");
    const { error } = await serviceClient().storage.from(input.bucket).upload(input.path, input.bytes, {
      cacheControl: "0",
      contentType: input.contentType,
      upsert: false,
    });
    if (!error) return;
    if (isObjectExists(error)) throw new ProductionStorageError("PRODUCTION_STORAGE_OBJECT_EXISTS");
    throw new ProductionStorageError("PRODUCTION_STORAGE_UNAVAILABLE");
  },
  async download(input) {
    if (!this.configured()) throw new ProductionStorageError("PRODUCTION_STORAGE_NOT_CONFIGURED");
    const { data, error } = await serviceClient().storage.from(input.bucket).download(input.path);
    if (error || !data) {
      if (error && isObjectMissing(error)) throw new ProductionStorageError("PRODUCTION_STORAGE_OBJECT_NOT_FOUND");
      throw new ProductionStorageError("PRODUCTION_STORAGE_UNAVAILABLE");
    }
    return new Uint8Array(await data.arrayBuffer());
  },
  async remove(input) {
    if (!this.configured()) throw new ProductionStorageError("PRODUCTION_STORAGE_NOT_CONFIGURED");
    for (let offset = 0; offset < input.paths.length; offset += 1_000) {
      const { error } = await serviceClient().storage
        .from(input.bucket)
        .remove(input.paths.slice(offset, offset + 1_000));
      if (error) throw new ProductionStorageError("PRODUCTION_STORAGE_UNAVAILABLE");
    }
  },
};
