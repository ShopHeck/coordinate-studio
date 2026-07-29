import { DesignStudio } from "@/components/designer/design-studio";
import { ScaffoldPage } from "@/components/layout/scaffold-page";
import { getPublicCatalog } from "@/lib/db/catalog-repository";

export const dynamic = "force-dynamic";

export default async function ExistingDesignPage({ params }: { params: Promise<{ projectId: string }> }) {
  const [{ projectId }, catalog] = await Promise.all([params, getPublicCatalog()]);
  return (
    <ScaffoldPage
      eyebrow="Engraving studio"
      title="Make the place unmistakably yours."
      description="Choose a production-aware template, personalize the details, and approve only when every element fits the safe engraving area."
    >
      <DesignStudio
        projectId={projectId}
        catalog={catalog.products}
        templates={catalog.templates}
      />
    </ScaffoldPage>
  );
}
