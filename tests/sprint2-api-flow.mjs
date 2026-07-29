import assert from "node:assert/strict";

const baseUrl = process.env.TEST_BASE_URL ?? "http://localhost:3000";

async function json(response) {
  return response.json();
}

const catalogResponse = await fetch(`${baseUrl}/api/v1/catalog/products`);
assert.equal(catalogResponse.status, 200);
const catalog = await json(catalogResponse);
assert.equal(catalog.meta.persistent, true, "Sprint 2 API flow requires a connected test database");
const variantId = catalog.data[0]?.variants[0]?.id;
assert.match(variantId ?? "", /^[0-9a-f-]{36}$/i);

const createPayload = {
  // This must be ignored: tenant authority comes from the server.
  tenantId: "00000000-0000-4000-8000-000000000999",
  productVariantId: variantId,
  name: "Sprint 2 API verification",
  latitude: 40.7128,
  longitude: -74.006,
  coordinateFormat: "decimal_degrees",
  placeLabel: "New York City",
  placeAddress: "New York, NY",
};

const createdResponse = await fetch(`${baseUrl}/api/v1/design-projects`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(createPayload),
});
assert.equal(createdResponse.status, 201);
assert.equal(createdResponse.headers.get("cache-control"), "private, no-store");
const sessionCookie = createdResponse.headers.get("set-cookie")?.split(";", 1)[0];
assert.ok(sessionCookie?.startsWith("cs_guest_session="));
const created = (await json(createdResponse)).data;
assert.equal(created.version, 1);

const ownedHeaders = { cookie: sessionCookie };
const resumeResponse = await fetch(`${baseUrl}/api/v1/design-projects/${created.id}`, {
  headers: ownedHeaders,
});
assert.equal(resumeResponse.status, 200);
assert.equal((await json(resumeResponse)).data.id, created.id);

const updatePayload = {
  ...createPayload,
  coordinateFormat: "degrees_minutes_seconds",
  expectedVersion: created.version,
};
const updateResponse = await fetch(`${baseUrl}/api/v1/design-projects/${created.id}`, {
  method: "PATCH",
  headers: { ...ownedHeaders, "content-type": "application/json" },
  body: JSON.stringify(updatePayload),
});
assert.equal(updateResponse.status, 200);
const updated = (await json(updateResponse)).data;
assert.equal(updated.version, 2);
assert.match(updated.formattedCoordinates, /N.*W/);

const staleResponse = await fetch(`${baseUrl}/api/v1/design-projects/${created.id}`, {
  method: "PATCH",
  headers: { ...ownedHeaders, "content-type": "application/json" },
  body: JSON.stringify(updatePayload),
});
assert.equal(staleResponse.status, 409);
assert.equal((await json(staleResponse)).error.code, "VERSION_CONFLICT");

const otherSessionResponse = await fetch(`${baseUrl}/api/v1/design-projects/${created.id}`);
assert.equal(otherSessionResponse.status, 404);

const secondCreateResponse = await fetch(`${baseUrl}/api/v1/design-projects`, {
  method: "POST",
  headers: { ...ownedHeaders, "content-type": "application/json" },
  body: JSON.stringify(createPayload),
});
assert.equal(secondCreateResponse.status, 201, "one guest session must support multiple projects");

console.log("Sprint 2 API flow passed: create, resume, update, conflict, isolation, multi-project.");
