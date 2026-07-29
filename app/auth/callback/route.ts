import { NextResponse } from "next/server";

import { createSupabaseServerClient, isSupabaseConfigured } from "@/lib/integrations/supabase/server";
import { safeLocalPath } from "@/lib/security/redirect";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const next = safeLocalPath(url.searchParams.get("next"));
  if (!code || !isSupabaseConfigured()) {
    return NextResponse.redirect(new URL(`/auth/sign-in?next=${encodeURIComponent(next)}&error=callback`, url));
  }
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    return NextResponse.redirect(new URL(`/auth/sign-in?next=${encodeURIComponent(next)}&error=callback`, url));
  }
  return NextResponse.redirect(new URL(next, url));
}
