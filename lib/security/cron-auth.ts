import { createHash, timingSafeEqual } from "node:crypto";

function digest(value: string) {
  return createHash("sha256").update(value).digest();
}

export function hasValidCronAuthorization(
  authorization: string | null,
  expectedSecret: string | undefined,
) {
  if (!expectedSecret || expectedSecret.length < 32 || !authorization?.startsWith("Bearer ")) {
    return false;
  }
  const supplied = authorization.slice("Bearer ".length);
  return timingSafeEqual(digest(supplied), digest(expectedSecret));
}
