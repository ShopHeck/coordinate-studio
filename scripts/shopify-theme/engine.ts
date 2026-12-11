// Storefront layout engine. Bundled into the theme app extension and loaded lazily the
// first time a shopper needs a preview. It is the same layout and SVG code the server
// uses to validate approval and export production files; the server always recomputes
// the document, so this copy only drives the preview. It makes no network requests.
import { formatCoordinates } from "@/lib/domain/coordinates/format";
import { layoutDesignDocument } from "@/lib/domain/design/layout";
import { renderDesignSvg } from "@/lib/domain/design/render-svg";

(self as unknown as { CoordinateStudioEngine: unknown }).CoordinateStudioEngine = {
  formatCoordinates,
  layout: layoutDesignDocument,
  svg: renderDesignSvg,
};
