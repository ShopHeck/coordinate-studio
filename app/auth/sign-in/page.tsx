import { MagicLinkForm } from "@/components/auth/magic-link-form";
import { ScaffoldPage } from "@/components/layout/scaffold-page";
import { isSupabaseConfigured } from "@/lib/integrations/supabase/server";
import { safeLocalPath } from "@/lib/security/redirect";

export const dynamic = "force-dynamic";

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const safeNext = safeLocalPath(next);
  return (
    <ScaffoldPage
      badge="Customer account"
      eyebrow="Customer account"
      title="Keep the design with you."
      description="Signing in identifies you; the server still verifies the guest session before transferring ownership of any design. Shopify merchants install and open Coordinate Studio directly from Shopify Admin."
    >
      <MagicLinkForm configured={isSupabaseConfigured()} next={safeNext} purpose="account" />
    </ScaffoldPage>
  );
}
