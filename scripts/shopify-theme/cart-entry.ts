// Cart handoff asset (coordinate-studio-cart.js), loaded only when a shopper adds an
// approved design to the cart. Kept apart from the layout engine, which makes no
// network requests.
import { addToCart } from "./cart";

(self as unknown as { CoordinateStudioCart: unknown }).CoordinateStudioCart = { add: addToCart };
