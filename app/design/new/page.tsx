import { LocationDesigner } from "@/components/designer/location-designer";
import { ScaffoldPage } from "@/components/layout/scaffold-page";
import { getServerEnv } from "@/lib/config/env";
import { getPublicCatalog } from "@/lib/db/catalog-repository";

export const dynamic = "force-dynamic";

export default async function NewDesignPage() {
  const catalog = await getPublicCatalog();
  const env = getServerEnv();
  return (
    <ScaffoldPage
      eyebrow="Guided designer"
      title="Place the memory precisely."
      description="Search for the place, refine the exact pin, or enter coordinates manually. Every format is calculated deterministically before the project is saved."
    >
      <LocationDesigner
        catalog={catalog.products}
        persistent={catalog.persistent}
        mapboxToken={env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN}
      />
    </ScaffoldPage>
  );
}
