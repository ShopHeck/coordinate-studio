import { uploadStorefrontVariantCustomMedia } from "@/lib/application/storefront-calibration";
import {
  storefrontCalibrationErrorResponse,
  storefrontCalibrationResponseHeaders,
} from "@/lib/application/storefront-calibration-errors";
import { StorefrontMediaError } from "@/lib/integrations/storage/storefront-media";
import { resolveStorefrontCatalogActor } from "@/lib/security/storefront-catalog-access";

function parseOptionalInt(value: FormDataEntryValue | null) {
  if (typeof value !== "string" || !value.trim()) return null;
  const parsed = Number.parseInt(value.trim(), 10);
  return Number.isFinite(parsed) && parsed > 0 && parsed <= 16_000 ? parsed : null;
}

export async function POST(
  request: Request,
  context: { params: Promise<{ variantId: string }> },
) {
  try {
    const actor = await resolveStorefrontCatalogActor(request);
    const { variantId } = await context.params;
    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      throw new StorefrontMediaError("STOREFRONT_MEDIA_UNSUPPORTED_TYPE");
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    const rawKind = formData.get("kind");
    const kind = rawKind === "studio_plate" ? "studio_plate" : "upload";
    const rawAlt = formData.get("altText");
    const altText = typeof rawAlt === "string" && rawAlt.trim()
      ? rawAlt.trim().slice(0, 140)
      : file.name
        ? file.name.replace(/\.[^.]+$/, "").slice(0, 140)
        : null;
    const data = await uploadStorefrontVariantCustomMedia(actor, variantId, {
      bytes,
      widthPx: parseOptionalInt(formData.get("widthPx")),
      heightPx: parseOptionalInt(formData.get("heightPx")),
      altText,
      kind,
    });
    return Response.json(
      { data },
      { status: 201, headers: storefrontCalibrationResponseHeaders },
    );
  } catch (error) {
    return storefrontCalibrationErrorResponse(error);
  }
}
