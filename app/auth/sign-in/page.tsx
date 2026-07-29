import { MagicLinkForm } from "@/components/auth/magic-link-form";
import { ScaffoldPage } from "@/components/layout/scaffold-page";
import { isSupabaseConfigured } from "@/lib/integrations/supabase/server";
import { safeLocalPath } from "@/lib/security/redirect";

export const dynamic = "force-dynamic";

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const safeNext = safeLocalPath(next);
  const shopifyInstall = safeNext.startsWith("/dashboard/products") && safeNext.includes("shopify=install");
  return (
    <ScaffoldPage
      badge={shopifyInstall ? "Secure store setup" : "Customer account"}
      eyebrow={shopifyInstall ? "Shopify connection" : "Customer account"}
      title={shopifyInstall ? "Sign in, then connect your store." : "Keep the design with you."}
      description={shopifyInstall
        ? "Sign in to choose the Coordinate Studio business that will own this connection. Shopify will verify store ownership before anything is connected."
        : "Signing in identifies you; the server still verifies the guest session before transferring ownership of any design."}
    >
      <MagicLinkForm configured={isSupabaseConfigured()} next={safeNext} purpose={shopifyInstall ? "shopify" : "account"} />
    </ScaffoldPage>
  );
}
