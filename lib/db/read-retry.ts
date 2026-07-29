const retryablePrismaCodes = new Set(["P1001", "P1002"]);
const retryableMessages = [
  "can't reach database server",
  "connection terminated unexpectedly",
  "connection closed unexpectedly",
];

export function isRetryableDatabaseReadError(error: unknown) {
  if (!error || typeof error !== "object") return false;
  const code = "code" in error ? error.code : undefined;
  if (typeof code === "string" && retryablePrismaCodes.has(code)) return true;
  const message = "message" in error ? error.message : undefined;
  return typeof message === "string"
    && retryableMessages.some((candidate) => message.toLowerCase().includes(candidate));
}

export function databaseReadRetryDelayMs(failedAttempt: number) {
  return Math.min(750, 150 * 2 ** Math.max(0, failedAttempt - 1));
}
