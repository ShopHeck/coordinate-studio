import assert from "node:assert/strict";

const baseUrl = process.env.TEST_BASE_URL ?? "http://localhost:3000";
const json = (response) => response.json();

const catalogResponse = await fetch(`${baseUrl}/api/v1/catalog/products`);
assert.equal(catalogResponse.status, 200);
const catalog = await json(catalogResponse);
assert.equal(catalog.meta.persistent, true, "Sprint 3 API flow requires PostgreSQL");
assert.equal(catalog.included.templates.length, 6);
const variantId = catalog.data[0].variants[0].id;
const template = catalog.included.templates.find((candidate) => candidate.slug === "coordinates-with-names");
assert.ok(template);

const createResponse = await fetch(`${baseUrl}/api/v1/design-projects`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({
    tenantId: "00000000-0000-4000-8000-000000000999",
    productVariantId: variantId,
    name: "Sprint 3 approval verification",
    latitude: 40.7128,
    longitude: -74.006,
    coordinateFormat: "cardinal",
    placeLabel: "New York City",
    placeAddress: "New York, NY",
  }),
});
assert.equal(createResponse.status, 201);
const sessionCookie = createResponse.headers.get("set-cookie")?.split(";", 1)[0];
assert.ok(sessionCookie?.startsWith("cs_guest_session="));
const created = (await json(createResponse)).data;
const ownedHeaders = { cookie: sessionCookie };

const personalization = {
  templateId: template.id,
  primaryText: "M + A",
  secondaryText: "",
  dateText: "OCT 12 · 2022",
  message: "Where our story began",
  fontFamily: "serif",
  alignment: "center",
  fontScale: 1,
  letterSpacingMm: 0.04,
};
const designResponse = await fetch(`${baseUrl}/api/v1/design-projects/${created.id}/design`, {
  method: "PATCH",
  headers: { ...ownedHeaders, "content-type": "application/json" },
  body: JSON.stringify({ ...personalization, expectedVersion: created.version }),
});
assert.equal(designResponse.status, 200);
const designed = (await json(designResponse)).data;
assert.equal(designed.status, "READY_FOR_APPROVAL");
assert.equal(designed.version, 2);
assert.equal(designed.canvasState.document.fitsSafeArea, true);

const unconfirmedApproval = await fetch(`${baseUrl}/api/v1/design-projects/${created.id}/approve`, {
  method: "POST",
  headers: { ...ownedHeaders, "content-type": "application/json" },
  body: JSON.stringify({ expectedVersion: designed.version, confirmSpelling: true }),
});
assert.equal(unconfirmedApproval.status, 400);

const approvalResponse = await fetch(`${baseUrl}/api/v1/design-projects/${created.id}/approve`, {
  method: "POST",
  headers: { ...ownedHeaders, "content-type": "application/json" },
  body: JSON.stringify({
    expectedVersion: designed.version,
    confirmSpelling: true,
    confirmLocation: true,
    confirmProduction: true,
  }),
});
assert.equal(approvalResponse.status, 200);
const approved = (await json(approvalResponse)).data;
assert.equal(approved.status, "APPROVED");
assert.equal(approved.version, 3);
assert.equal(approved.approvedVersion, 3);

const lockedEdit = await fetch(`${baseUrl}/api/v1/design-projects/${created.id}/design`, {
  method: "PATCH",
  headers: { ...ownedHeaders, "content-type": "application/json" },
  body: JSON.stringify({ ...personalization, expectedVersion: approved.version }),
});
assert.equal(lockedEdit.status, 423);
assert.equal((await json(lockedEdit)).error.code, "PROJECT_LOCKED");

const duplicateResponse = await fetch(`${baseUrl}/api/v1/design-projects/${created.id}/duplicate`, {
  method: "POST",
  headers: ownedHeaders,
});
assert.equal(duplicateResponse.status, 201);
const duplicate = (await json(duplicateResponse)).data;
assert.equal(duplicate.status, "READY_FOR_APPROVAL");
assert.equal(duplicate.version, 1);

const overflowResponse = await fetch(`${baseUrl}/api/v1/design-projects/${duplicate.id}/design`, {
  method: "PATCH",
  headers: { ...ownedHeaders, "content-type": "application/json" },
  body: JSON.stringify({
    ...personalization,
    primaryText: "A VERY LONG SET OF NAMES THAT CANNOT FIT",
    fontScale: 1.25,
    letterSpacingMm: 0.5,
    expectedVersion: duplicate.version,
  }),
});
assert.equal(overflowResponse.status, 200);
const overflow = (await json(overflowResponse)).data;
assert.equal(overflow.status, "DRAFT");
assert.equal(overflow.canvasState.document.fitsSafeArea, false);

const unsafeDuplicateResponse = await fetch(`${baseUrl}/api/v1/design-projects/${duplicate.id}/duplicate`, {
  method: "POST",
  headers: ownedHeaders,
});
assert.equal(unsafeDuplicateResponse.status, 201);
const unsafeDuplicate = (await json(unsafeDuplicateResponse)).data;
assert.equal(unsafeDuplicate.status, "DRAFT", "duplicating an unsafe saved design must not mark it ready");
assert.equal(unsafeDuplicate.approvedVersion, null);

const unsafeApproval = await fetch(`${baseUrl}/api/v1/design-projects/${duplicate.id}/approve`, {
  method: "POST",
  headers: { ...ownedHeaders, "content-type": "application/json" },
  body: JSON.stringify({
    expectedVersion: overflow.version,
    confirmSpelling: true,
    confirmLocation: true,
    confirmProduction: true,
  }),
});
assert.equal(unsafeApproval.status, 422);
assert.equal((await json(unsafeApproval)).error.code, "SAFE_AREA_VIOLATION");

const unauthenticatedClaim = await fetch(`${baseUrl}/api/v1/design-projects/${created.id}/claim`, {
  method: "POST",
  headers: ownedHeaders,
});
assert.equal(unauthenticatedClaim.status, 401);

const archiveResponse = await fetch(`${baseUrl}/api/v1/design-projects/${duplicate.id}`, {
  method: "DELETE",
  headers: { ...ownedHeaders, "content-type": "application/json" },
  body: JSON.stringify({ expectedVersion: overflow.version }),
});
assert.equal(archiveResponse.status, 200);
assert.equal((await json(archiveResponse)).data.status, "ARCHIVED");

const archiveUnsafeDuplicate = await fetch(`${baseUrl}/api/v1/design-projects/${unsafeDuplicate.id}`, {
  method: "DELETE",
  headers: { ...ownedHeaders, "content-type": "application/json" },
  body: JSON.stringify({ expectedVersion: unsafeDuplicate.version }),
});
assert.equal(archiveUnsafeDuplicate.status, 200);

const crossSessionRead = await fetch(`${baseUrl}/api/v1/design-projects/${created.id}`);
assert.equal(crossSessionRead.status, 404);

console.log(`Sprint 3 API flow passed. Approved project: ${created.id}`);
