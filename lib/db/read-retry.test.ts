import { describe, expect, it } from "vitest";

import { databaseReadRetryDelayMs, isRetryableDatabaseReadError } from "@/lib/db/read-retry";

describe("database read retry classification", () => {
  it("retries connection establishment failures", () => {
    expect(isRetryableDatabaseReadError({ code: "P1001", message: "unreachable" })).toBe(true);
    expect(isRetryableDatabaseReadError(new Error("Connection terminated unexpectedly"))).toBe(true);
  });

  it("does not retry validation or business errors", () => {
    expect(isRetryableDatabaseReadError({ code: "P2002", message: "unique constraint" })).toBe(false);
    expect(isRetryableDatabaseReadError(new Error("PROJECT_NOT_FOUND"))).toBe(false);
  });

  it("uses short bounded backoff", () => {
    expect([1, 2, 3, 4].map(databaseReadRetryDelayMs)).toEqual([150, 300, 600, 750]);
  });
});
