import { CheckoutExperience } from "@/components/commerce/checkout-experience";
import { ScaffoldPage } from "@/components/layout/scaffold-page";

export const dynamic = "force-dynamic";

export default async function CheckoutPage({ searchParams }: { searchParams: Promise<{ cancelled?: string; orderId?: string }> }) {
  const { cancelled, orderId } = await searchParams;
  return (
    <ScaffoldPage eyebrow="Secure checkout" title="Complete the order." description="The server recalculates every line, freezes the approved design, and hands payment collection to Stripe.">
      <CheckoutExperience cancelledOrderId={cancelled === "1" && orderId ? orderId : null} />
    </ScaffoldPage>
  );
}
