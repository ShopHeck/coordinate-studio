import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Shopify CLI bundles extensions with esbuild, which falls back to the root
// Next.js tsconfig (React JSX) when an extension has none. Preact's render()
// then receives React elements and the block renders blank in Admin/checkout.
const root = join(__dirname, "..", "extensions");
const preactExtensions = readdirSync(root).filter((name) => {
  const pkg = join(root, name, "package.json");
  return existsSync(pkg) && /"preact"/.test(readFileSync(pkg, "utf8"));
});

describe("Preact UI extensions", () => {
  it("are discovered", () => {
    expect(preactExtensions).toEqual(
      expect.arrayContaining(["coordinate-studio-order-admin", "coordinate-studio-order-proof"]),
    );
  });

  it.each(preactExtensions)("%s compiles JSX with preact", (name) => {
    const config = JSON.parse(readFileSync(join(root, name, "tsconfig.json"), "utf8"));
    expect(config.compilerOptions.jsx).toBe("react-jsx");
    expect(config.compilerOptions.jsxImportSource).toBe("preact");
  });
});
