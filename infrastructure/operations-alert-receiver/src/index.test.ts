import { describe, expect, it } from "vitest";

import { handleOperationsAlertRequest } from "./index";

const token = "staging-alert-token-with-at-least-32-characters";

class FakeD1 {
  private receipts = new Map<string, string>();

  prepare(query: string) {
    let values: unknown[] = [];
    const statement = {
      bind: (...bound: unknown[]) => {
        values = bound;
        return statement;
      },
      run: async () => {
        if (query.includes("INSERT OR IGNORE")) this.receipts.set(String(values[1]), String(values[0]));
        return { success: true };
      },
      first: async <T>() => {
        const id = this.receipts.get(String(values[0]));
        return (id ? { id } : null) as T | null;
      },
    };
    return statement;
  }
}

function alertBody(extra: Record<string, unknown> = {}) {
  return {
    schema_version: 1,
    service: "coordinate-studio",
    environment: "staging",
    occurred_at: new Date().toISOString(),
    severity: "warning",
    code: "STAGING_SUBMISSION_ALERT_TEST",
    metrics: { syntheticFailures: 1 },
    ...extra,
  };
}

function request(body: unknown, authorization = `Bearer ${token}`) {
  return new Request("https://alerts.example.com/v1/alerts", {
    method: "POST",
    headers: { authorization, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("operations alert receiver", () => {
  it("stores a valid PII-free receipt", async () => {
    const response = await handleOperationsAlertRequest(request(alertBody()), {
      DB: new FakeD1(),
      ALERT_ENVIRONMENT: "staging",
      INGEST_TOKEN: token,
      RETENTION_DAYS: "90",
    });
    expect(response.status).toBe(202);
    expect(await response.json()).toMatchObject({ accepted: true });
  });

  it("fails closed when its secret is absent", async () => {
    const response = await handleOperationsAlertRequest(request(alertBody()), {
      DB: new FakeD1(),
      ALERT_ENVIRONMENT: "staging",
      RETENTION_DAYS: "90",
    });
    expect(response.status).toBe(503);
  });

  it("rejects unauthenticated requests", async () => {
    const response = await handleOperationsAlertRequest(request(alertBody(), "Bearer wrong"), {
      DB: new FakeD1(),
      ALERT_ENVIRONMENT: "staging",
      INGEST_TOKEN: token,
      RETENTION_DAYS: "90",
    });
    expect(response.status).toBe(401);
  });

  it("rejects any extra identity or coordinate data", async () => {
    for (const extra of [{ email: "buyer@example.com" }, { coordinates: "private" }]) {
      const response = await handleOperationsAlertRequest(request(alertBody(extra)), {
        DB: new FakeD1(),
        ALERT_ENVIRONMENT: "staging",
        INGEST_TOKEN: token,
        RETENTION_DAYS: "90",
      });
      expect(response.status).toBe(400);
    }
  });

  it("rejects a valid envelope from the wrong deployment environment", async () => {
    const response = await handleOperationsAlertRequest(request(alertBody({
      environment: "production",
    })), {
      DB: new FakeD1(),
      ALERT_ENVIRONMENT: "staging",
      INGEST_TOKEN: token,
      RETENTION_DAYS: "90",
    });
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: "environment_mismatch" });
  });

  it("accepts production alerts only when configured as the production receiver", async () => {
    const response = await handleOperationsAlertRequest(request(alertBody({
      environment: "production",
    })), {
      DB: new FakeD1(),
      ALERT_ENVIRONMENT: "production",
      INGEST_TOKEN: token,
      RETENTION_DAYS: "90",
    });
    expect(response.status).toBe(202);
  });
});
