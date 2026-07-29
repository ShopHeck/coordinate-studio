import { OrderConfirmation } from "@/components/commerce/order-confirmation";
import { ScaffoldPage } from "@/components/layout/scaffold-page";

export const dynamic = "force-dynamic";

export default async function OrderConfirmationPage({ params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params;
  return (
    <ScaffoldPage eyebrow="Order status" title="Your coordinates are in careful hands." description="Payment and production readiness are derived from server records, never the redirect URL.">
      <OrderConfirmation orderId={orderId} />
    </ScaffoldPage>
  );
}
