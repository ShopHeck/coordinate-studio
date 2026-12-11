import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { gzipSync } from "node:zlib";

const files = {
  javascript: new URL("../extensions/coordinate-studio/assets/coordinate-studio.js", import.meta.url),
  stylesheet: new URL("../extensions/coordinate-studio/assets/coordinate-studio.css", import.meta.url),
  liquid: new URL("../extensions/coordinate-studio/blocks/coordinate-studio.liquid", import.meta.url),
};

const budgets = {
  javascript: 10_000,
  stylesheet: 12_000,
  liquid: 10_000,
  totalGzip: 12_000,
};

const contents = Object.fromEntries(
  await Promise.all(Object.entries(files).map(async ([key, url]) => [key, await readFile(url, "utf8")])),
);
const rawBytes = Object.fromEntries(
  Object.entries(contents).map(([key, value]) => [key, Buffer.byteLength(value, "utf8")]),
);
const gzipBytes = Object.fromEntries(
  Object.entries(contents).map(([key, value]) => [key, gzipSync(value, { level: 9 }).byteLength]),
);

assert.ok(rawBytes.javascript <= budgets.javascript, "THEME_JAVASCRIPT_BUDGET_EXCEEDED");
assert.ok(rawBytes.stylesheet <= budgets.stylesheet, "THEME_STYLESHEET_BUDGET_EXCEEDED");
assert.ok(rawBytes.liquid <= budgets.liquid, "THEME_LIQUID_BUDGET_EXCEEDED");
assert.ok(
  Object.values(gzipBytes).reduce((total, bytes) => total + bytes, 0) <= budgets.totalGzip,
  "THEME_TOTAL_GZIP_BUDGET_EXCEEDED",
);

assert.match(contents.liquid, /"target":\s*"section"/);
assert.match(contents.liquid, /"templates":\s*\["product"\]/);
assert.match(contents.liquid, /"stylesheet":\s*"coordinate-studio\.css"/);
assert.match(contents.liquid, /"javascript":\s*"coordinate-studio\.js"/);
assert.doesNotMatch(contents.liquid, /<script\b|https?:\/\//i, "THEME_BLOCK_MUST_NOT_INLINE_OR_REMOTE_LOAD_SCRIPTS");
assert.doesNotMatch(contents.javascript, /XMLHttpRequest|document\.write|localStorage|sessionStorage/i);
assert.doesNotMatch(contents.javascript, /https?:\/\//i, "THEME_SCRIPT_MUST_USE_SHOPIFY_RELATIVE_ENDPOINTS");
assert.match(contents.stylesheet, /min-height:\s*44px/);
assert.match(contents.stylesheet, /prefers-reduced-motion:\s*reduce/);
assert.match(contents.liquid, /aria-current="step"/);
assert.match(contents.liquid, /aria-labelledby="cs-(?:place|style|approve)-heading-/);
assert.match(contents.javascript, /aria-current/);
assert.match(contents.javascript, /aria-busy/);
assert.match(contents.stylesheet, /h3:focus-visible/);
assert.match(contents.stylesheet, /container-type:\s*inline-size/);
assert.match(contents.stylesheet, /@container\s*\(max-width:\s*699px\)/);
assert.match(contents.stylesheet, /grid-template-columns:\s*minmax\(0,\s*\.95fr\)\s+minmax\(0,\s*1\.05fr\)/);
assert.doesNotMatch(contents.stylesheet, /grid-template-columns:[^;]*minmax\(320px/);
assert.match(contents.javascript, /\.style\.objectFit\s*=\s*[^;]+\.preview\.transform\.imageFit/);

console.log(JSON.stringify({
  passed: true,
  rawBytes,
  gzipBytes,
  totalGzipBytes: Object.values(gzipBytes).reduce((total, bytes) => total + bytes, 0),
  budgets,
}));
