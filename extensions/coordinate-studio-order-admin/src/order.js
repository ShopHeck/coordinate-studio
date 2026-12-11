// Pure helpers for the order-details block; no `shopify` global here.

export function numericOrderId(gid) {
  const match = /^gid:\/\/shopify\/Order\/(\d{1,20})$/.exec(typeof gid === "string" ? gid : "");
  return match ? match[1] : null;
}

const statusDisplay = {
  QUEUED: { label: "Queued", tone: "info" },
  NEEDS_REVIEW: { label: "Needs review", tone: "warning" },
  READY: { label: "Ready to engrave", tone: "info" },
  ENGRAVING: { label: "Engraving", tone: "info" },
  QUALITY_CONTROL: { label: "Quality check", tone: "info" },
  PASSED: { label: "Passed QC", tone: "success" },
  FAILED: { label: "Failed QC", tone: "critical" },
  COMPLETED: { label: "Completed", tone: "success" },
  CANCELLED: { label: "Cancelled", tone: "neutral" },
};

export function productionStatusDisplay(status) {
  if (status === null || status === undefined) return { label: "No production job", tone: "warning" };
  return Object.hasOwn(statusDisplay, status) ? statusDisplay[status] : { label: "Unknown", tone: "neutral" };
}

const issueLabels = {
  PERSONALIZATION_FEE_MISSING: "Personalization fee not paid",
};

/** Summarizes open review issues; production-blocking ones are the default wording. */
export function issueSummary(codes) {
  const list = Array.isArray(codes) ? codes : [];
  if (list.length === 0) return null;
  const fee = list.filter((code) => code === "PERSONALIZATION_FEE_MISSING").length;
  const blocking = list.length - fee;
  const parts = [];
  if (blocking > 0) parts.push(`${blocking} line${blocking === 1 ? "" : "s"} need review before production`);
  if (fee > 0) parts.push(`${issueLabels.PERSONALIZATION_FEE_MISSING} on ${fee} line${fee === 1 ? "" : "s"}`);
  return parts.join(" · ");
}

/** Validates the backend payload into a render model, discarding anything unexpected. */
export function orderModel(body) {
  const data = body && typeof body === "object" ? body.data : null;
  if (!data || !Array.isArray(data.items)) return null;
  return {
    orderNumber: typeof data.orderNumber === "string" ? data.orderNumber : "",
    issues: issueSummary(data.openIssues),
    items: data.items.slice(0, 50).map((item, index) => ({
      key: `${index}`,
      productName: typeof item.productName === "string" ? item.productName : "Personalized item",
      quantity: Number.isInteger(item.quantity) ? item.quantity : 1,
      status: productionStatusDisplay(item.productionStatus),
      proofUrl: item.proof && typeof item.proof.url === "string" && /^https:\/\//.test(item.proof.url) ? item.proof.url : null,
    })),
  };
}
