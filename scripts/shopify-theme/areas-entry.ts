// Additional engraving areas asset (coordinate-studio-areas.js), loaded only for
// products with extra areas such as a pendant back. Uses the shared layout engine
// the controller has already loaded; makes no network requests of its own.
import { mountAreas } from "./areas";

(self as unknown as { CoordinateStudioAreas: unknown }).CoordinateStudioAreas = { mount: mountAreas };
