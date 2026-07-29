const TOKEN_BYTES = 32;

function bytesToHex(bytes: Uint8Array) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function createGuestToken() {
  return bytesToHex(crypto.getRandomValues(new Uint8Array(TOKEN_BYTES)));
}

export function isGuestToken(value: string | undefined): value is string {
  return Boolean(value && /^[a-f0-9]{64}$/.test(value));
}

export async function hashGuestToken(token: string, secret: string) {
  if (!isGuestToken(token)) throw new Error("INVALID_GUEST_TOKEN");
  if (secret.length < 32) throw new Error("INVALID_SESSION_HASH_SECRET");

  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(token));
  return bytesToHex(new Uint8Array(signature));
}
