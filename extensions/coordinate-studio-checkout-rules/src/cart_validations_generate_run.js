// @ts-check

/**
 * Coordinate Studio checkout rules.
 *
 * Runs on Shopify's servers for every cart and checkout validation. It never
 * trusts storefront JavaScript: it reads the cart lines Shopify holds and the
 * product tags the merchant set in Shopify Admin.
 *
 * Rule 1: a line for a product tagged `cs-personalization-required` must carry
 * a well-formed `_coordinate_studio_design` reference. Coordinate Studio adds
 * that property only after the shopper approves a design.
 *
 * Rule 2: a line whose approval asked for a personalization fee
 * (`_coordinate_studio_fee`) must have nested fee lines (products tagged
 * `cs-personalization-fee`) covering its full quantity. Rule 2 runs at
 * checkout only, so a shopper can still fix the quantities in the cart.
 *
 * A forged reference passes the format check here; order ingest rejects it
 * against the server's records and puts the order in manual review.
 */

const DESIGN_REFERENCE = /^csd_[A-Za-z0-9_-]{32,72}$/;
const CHECKOUT_STEPS = new Set(["CHECKOUT_INTERACTION", "CHECKOUT_COMPLETION"]);

/**
 * @typedef {{
 *   id: string;
 *   quantity: number;
 *   design?: { value?: string | null } | null;
 *   fee?: { value?: string | null } | null;
 *   parentRelationship?: { parent: { id: string } } | null;
 *   merchandise: {
 *     __typename: string;
 *     id?: string;
 *     product?: {
 *       title?: string;
 *       personalizationRequired?: boolean;
 *       personalizationFee?: boolean;
 *     };
 *   };
 * }} CartLine
 * @typedef {{ buyerJourney?: { step?: string | null } | null; cart: { lines: CartLine[] } }} RunInput
 * @typedef {{ message: string; target: string }} ValidationError
 */

/** @param {CartLine} line */
function productTitle(line) {
  return line.merchandise.product?.title?.trim() || "this item";
}

/** @param {CartLine} line */
function hasApprovedDesign(line) {
  const value = line.design?.value?.trim();
  return Boolean(value && DESIGN_REFERENCE.test(value));
}

/**
 * @param {RunInput} input
 * @returns {{ operations: Array<{ validationAdd: { errors: ValidationError[] } }> }}
 */
export function cartValidationsGenerateRun(input) {
  /** @type {ValidationError[]} */
  const errors = [];
  const lines = input.cart?.lines ?? [];
  const atCheckout = CHECKOUT_STEPS.has(input.buyerJourney?.step ?? "");

  /** @type {Map<string, number>} */
  const feeQuantityByParent = new Map();
  for (const line of lines) {
    const parentId = line.parentRelationship?.parent?.id;
    if (!parentId || !line.merchandise.product?.personalizationFee) continue;
    feeQuantityByParent.set(parentId, (feeQuantityByParent.get(parentId) ?? 0) + line.quantity);
  }

  lines.forEach((line, index) => {
    if (line.merchandise.__typename !== "ProductVariant") return;
    const approved = hasApprovedDesign(line);

    if (line.merchandise.product?.personalizationRequired && !approved) {
      errors.push({
        message: `Personalize ${productTitle(line)} before checkout: open the product, approve your design, and add it to the cart from there.`,
        target: `$.cart.lines[${index}].quantity`,
      });
      return;
    }

    if (!atCheckout || !approved || line.fee?.value !== "required") return;
    const covered = feeQuantityByParent.get(line.id) ?? 0;
    if (covered >= line.quantity) return;
    errors.push({
      message: covered === 0
        ? `The personalization fee for ${productTitle(line)} was removed. Remove the item and personalize it again, or contact the store.`
        : `Set the personalization fee quantity for ${productTitle(line)} to ${line.quantity} to match the item.`,
      target: `$.cart.lines[${index}].quantity`,
    });
  });

  return { operations: [{ validationAdd: { errors } }] };
}
