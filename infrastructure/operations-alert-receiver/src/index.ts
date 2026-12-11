import {
  isFreshOperationsAlert,
  operationsAlertEnvelopeSchema,
  operationsAlertEnvironmentSchema,
} from "../../../lib/domain/operations/operations-alert";

interface D1RunResult {
  success: boolean;
}

interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  first<T>(): Promise<T | null>;
  run(): Promise<D1RunResult>;
}

interface D1DatabaseBinding {
  prepare(query: string): D1Statement;
}

interface Env {
  DB: D1DatabaseBinding;
  ALERT_ENVIRONMENT?: string;
  INGEST_TOKEN?: string;
  RETENTION_DAYS: string;
}

interface ScheduledController {
  waitUntil(promise: Promise<unknown>): void;
}

const jsonHeaders = {
  "cache-control": "no-store",
  "content-security-policy": "default-src 'none'; frame-ancestors 'none'",
  "content-type": "application/json; charset=utf-8",
  "x-content-type-options": "nosniff",
};

function json(body: unknown, status: number) {
  return Response.json(body, { status, headers: jsonHeaders });
}

async function sha256(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function hasValidBearerToken(request: Request, expectedToken: string | undefined) {
  if (!expectedToken || expectedToken.length < 32) return false;
  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) return false;
  const suppliedToken = authorization.slice("Bearer ".length);
  if (suppliedToken.length < 32) return false;
  const [suppliedDigest, expectedDigest] = await Promise.all([
    sha256(suppliedToken),
    sha256(expectedToken),
  ]);
  return suppliedDigest === expectedDigest;
}

async function receiveAlert(request: Request, env: Env) {
  const configuredEnvironment = operationsAlertEnvironmentSchema.safeParse(env.ALERT_ENVIRONMENT);
  if (!configuredEnvironment.success || !env.INGEST_TOKEN || env.INGEST_TOKEN.length < 32) {
    return json({ error: "receiver_not_configured" }, 503);
  }
  if (!(await hasValidBearerToken(request, env.INGEST_TOKEN))) {
    return json({ error: "unauthorized" }, 401);
  }
  const contentType = request.headers.get("content-type")?.split(";", 1)[0]?.trim();
  if (contentType !== "application/json") return json({ error: "unsupported_media_type" }, 415);
  const declaredLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declaredLength) && declaredLength > 4_096) {
    return json({ error: "payload_too_large" }, 413);
  }
  const rawBody = await request.text();
  if (new TextEncoder().encode(rawBody).byteLength > 4_096) {
    return json({ error: "payload_too_large" }, 413);
  }
  let candidate: unknown;
  try {
    candidate = JSON.parse(rawBody);
  } catch {
    return json({ error: "invalid_json" }, 400);
  }
  const parsed = operationsAlertEnvelopeSchema.safeParse(candidate);
  if (!parsed.success) return json({ error: "invalid_alert_contract" }, 400);
  if (parsed.data.environment !== configuredEnvironment.data) {
    return json({ error: "environment_mismatch" }, 409);
  }
  if (!isFreshOperationsAlert(parsed.data.occurred_at, new Date())) {
    return json({ error: "stale_or_future_alert" }, 409);
  }

  const digest = await sha256(rawBody);
  const candidateReceiptId = crypto.randomUUID();
  const receivedAt = new Date().toISOString();
  const insert = await env.DB.prepare(`
    INSERT OR IGNORE INTO operations_alert_receipts (
      id, source_digest, service, environment, severity, code,
      occurred_at, received_at, metrics_json, acknowledged_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)
  `).bind(
    candidateReceiptId,
    digest,
    parsed.data.service,
    parsed.data.environment,
    parsed.data.severity,
    parsed.data.code,
    parsed.data.occurred_at,
    receivedAt,
    JSON.stringify(parsed.data.metrics),
  ).run();
  if (!insert.success) return json({ error: "receipt_store_failed" }, 503);
  const stored = await env.DB.prepare(
    "SELECT id FROM operations_alert_receipts WHERE source_digest = ? LIMIT 1",
  ).bind(digest).first<{ id: string }>();
  if (!stored) return json({ error: "receipt_store_failed" }, 503);
  return json({ accepted: true, receipt_id: stored.id }, 202);
}

export async function handleOperationsAlertRequest(request: Request, env: Env) {
  const url = new URL(request.url);
  if (request.method === "GET" && url.pathname === "/health") {
    return json({ status: "ok", service: "coordinate-studio-operations-alerts" }, 200);
  }
  if (request.method === "POST" && url.pathname === "/v1/alerts") {
    return receiveAlert(request, env);
  }
  return json({ error: "not_found" }, 404);
}

const operationsAlertWorker = {
  fetch(request: Request, env: Env) {
    return handleOperationsAlertRequest(request, env).catch(() => json({ error: "internal_error" }, 500));
  },
  scheduled(_event: unknown, env: Env, controller: ScheduledController) {
    const configuredDays = Number(env.RETENTION_DAYS);
    const retentionDays = Number.isInteger(configuredDays) && configuredDays >= 30 && configuredDays <= 365
      ? configuredDays
      : 90;
    controller.waitUntil(env.DB.prepare(
      "DELETE FROM operations_alert_receipts WHERE received_at < datetime('now', ?)",
    ).bind(`-${retentionDays} days`).run());
  },
};

export default operationsAlertWorker;
