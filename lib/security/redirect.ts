const encodedPathSeparator = /%(?:2f|5c)/i;
const controlCharacter = /[\u0000-\u001f\u007f]/;

/** Returns a same-site path suitable for post-auth redirects. */
export function safeLocalPath(value: string | null | undefined, fallback = "/account/designs") {
  if (
    !value?.startsWith("/")
    || value.startsWith("//")
    || value.includes("\\")
    || encodedPathSeparator.test(value)
    || controlCharacter.test(value)
  ) {
    return fallback;
  }
  return value;
}
