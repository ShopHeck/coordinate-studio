import type { PoolConfig } from "pg";

import { SUPABASE_ROOT_CA } from "@/lib/db/supabase-ca";

const URL_SSL_OPTIONS = ["sslmode", "sslcert", "sslkey", "sslrootcert", "uselibpqcompat"];

export function prismaPgConfig(connectionString: string): PoolConfig {
  const url = new URL(connectionString);
  if (!url.hostname.endsWith(".supabase.com")) return { connectionString };

  for (const option of URL_SSL_OPTIONS) url.searchParams.delete(option);
  return {
    connectionString: url.toString(),
    ssl: {
      ca: SUPABASE_ROOT_CA,
      rejectUnauthorized: true,
    },
  };
}
