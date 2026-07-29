import { CartExperience } from "@/components/commerce/cart-experience";
import { ScaffoldPage } from "@/components/layout/scaffold-page";

export const dynamic = "force-dynamic";

export default function CartPage() {
  return (
    <ScaffoldPage eyebrow="Private cart" title="Review the piece before purchase." description="Every line is repriced on the server and points to the exact customer-approved design version.">
      <CartExperience />
    </ScaffoldPage>
  );
}
