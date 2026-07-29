import { getSupabaseIdentity, isSupabaseConfigured } from "@/lib/integrations/supabase/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const identity = await getSupabaseIdentity();
  return Response.json({
    data: {
      configured: isSupabaseConfigured(),
      authenticated: Boolean(identity),
      email: identity?.email ?? null,
    },
  }, { headers: { "cache-control": "private, no-store", "x-content-type-options": "nosniff" } });
}
