import "server-only";

import { requireEnv } from "@/lib/config/env";

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function bytesToBase64(bytes: Uint8Array) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function base64ToBytes(value: string) {
  const binary = atob(value);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

async function encryptionKey() {
  const raw = base64ToBytes(requireEnv("STOREFRONT_CREDENTIAL_ENCRYPTION_KEY"));
  if (raw.byteLength !== 32) throw new Error("INVALID_STOREFRONT_CREDENTIAL_ENCRYPTION_KEY");
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}

export async function encryptCredential(value: string, context: string) {
  if (!value) throw new Error("EMPTY_STOREFRONT_CREDENTIAL");
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: encoder.encode(context) },
    await encryptionKey(),
    encoder.encode(value),
  );
  return `v1.${bytesToBase64(iv)}.${bytesToBase64(new Uint8Array(encrypted))}`;
}

export async function decryptCredential(envelope: string, context: string) {
  const [version, encodedIv, encodedCiphertext] = envelope.split(".");
  if (version !== "v1" || !encodedIv || !encodedCiphertext) throw new Error("INVALID_STOREFRONT_CREDENTIAL_ENVELOPE");
  const decrypted = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: base64ToBytes(encodedIv), additionalData: encoder.encode(context) },
    await encryptionKey(),
    base64ToBytes(encodedCiphertext),
  );
  return decoder.decode(decrypted);
}
