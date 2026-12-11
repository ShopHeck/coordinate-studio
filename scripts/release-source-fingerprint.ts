import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const deployablePrefixes = [
  "app/",
  "components/",
  "extensions/",
  "lib/",
  "prisma/",
  "public/",
] as const;

const deployableRootFiles = new Set([
  "next.config.ts",
  "package-lock.json",
  "package.json",
  "postcss.config.mjs",
  "prisma.config.ts",
  "proxy.ts",
  "shopify.app.production.toml",
  "tsconfig.json",
  "vercel.json",
]);

export function releaseSourceFiles() {
  const output = execFileSync(
    "git",
    ["ls-files", "--cached", "--others", "--exclude-standard", "-z"],
    { encoding: "buffer" },
  );
  return output.toString("utf8")
    .split("\0")
    .filter(Boolean)
    .filter((path) => (
      deployableRootFiles.has(path)
      || deployablePrefixes.some((prefix) => path.startsWith(prefix))
    ))
    .sort();
}

export function releaseSourceFingerprint() {
  const hash = createHash("sha256");
  const files = releaseSourceFiles();
  for (const path of files) {
    hash.update(path);
    hash.update("\0");
    hash.update(readFileSync(path));
    hash.update("\0");
  }
  return { sha256: hash.digest("hex"), fileCount: files.length };
}

if (process.argv[1]?.endsWith("release-source-fingerprint.ts")) {
  console.log(JSON.stringify(releaseSourceFingerprint(), null, 2));
}
