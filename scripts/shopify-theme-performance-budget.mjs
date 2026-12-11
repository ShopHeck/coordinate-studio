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
  stylesheet: 12_500,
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

// Lazily loaded assets: the shared layout engine and one outline font per family. They
// are fetched only after a shopper engages with the block, so they are budgeted
// separately from the eager product-page payload above.
const lazyBudgets = { engine: { raw: 12_000, gzip: 5_000 }, font: { gzip: 60_000 } };
const assetsUrl = new URL("../extensions/coordinate-studio/assets/", import.meta.url);
const engine = await readFile(new URL("coordinate-studio-engine.js", assetsUrl), "utf8");
assert.ok(Buffer.byteLength(engine) <= lazyBudgets.engine.raw, "THEME_ENGINE_BUDGET_EXCEEDED");
assert.ok(gzipSync(engine, { level: 9 }).byteLength <= lazyBudgets.engine.gzip, "THEME_ENGINE_GZIP_BUDGET_EXCEEDED");
assert.doesNotMatch(engine, /XMLHttpRequest|fetch\(|eval\(|new Function|document\.write|localStorage|sessionStorage/);
assert.doesNotMatch(engine, /[^\x00-\x7f]/, "THEME_ENGINE_MUST_BE_ASCII");
assert.doesNotMatch(contents.javascript, /[^\x00-\x7f]/, "THEME_CONTROLLER_MUST_BE_ASCII");
// The cart handoff may call exactly one endpoint: Shopify's own cart/add.js.
const cartAsset = await readFile(new URL("coordinate-studio-cart.js", assetsUrl), "utf8");
assert.ok(Buffer.byteLength(cartAsset) <= 3_000, "THEME_CART_BUDGET_EXCEEDED");
assert.equal(cartAsset.match(/fetch\(/g)?.length, 1, "THEME_CART_SINGLE_REQUEST");
assert.match(cartAsset, /cart\/add\.js/);
assert.doesNotMatch(cartAsset, /XMLHttpRequest|eval\(|new Function|document\.write|localStorage|sessionStorage|https?:\/\//);
assert.doesNotMatch(cartAsset, /[^\x00-\x7f]/, "THEME_CART_MUST_BE_ASCII");
assert.doesNotMatch(contents.javascript, /cart\/add\.js/, "THEME_CONTROLLER_MUST_LOAD_CART_LAZILY");
// Additional engraving areas: loaded only for products with extra areas. Pure UI over
// the already-loaded engine, so it may make no network requests at all.
const areasAsset = await readFile(new URL("coordinate-studio-areas.js", assetsUrl), "utf8");
assert.ok(Buffer.byteLength(areasAsset) <= 4_000, "THEME_AREAS_BUDGET_EXCEEDED");
assert.doesNotMatch(areasAsset, /fetch\(|XMLHttpRequest|eval\(|new Function|document\.write|localStorage|sessionStorage|innerHTML|https?:\/\//);
assert.doesNotMatch(areasAsset, /[^\x00-\x7f]/, "THEME_AREAS_MUST_BE_ASCII");
assert.doesNotMatch(contents.javascript, /cs-personalizer__area-preview/, "THEME_CONTROLLER_MUST_LOAD_AREAS_LAZILY");
assert.match(contents.javascript, /areas\.js/, "THEME_CONTROLLER_LOADS_AREAS_ON_DEMAND");
const lazyGzip = {
  engine: gzipSync(engine, { level: 9 }).byteLength,
  cart: gzipSync(cartAsset, { level: 9 }).byteLength,
  areas: gzipSync(areasAsset, { level: 9 }).byteLength,
};
for (const family of ["serif", "sans", "condensed"]) {
  const font = await readFile(new URL(`coordinate-studio-font-${family}.js`, assetsUrl), "utf8");
  lazyGzip[family] = gzipSync(font, { level: 9 }).byteLength;
  assert.ok(lazyGzip[family] <= lazyBudgets.font.gzip, `THEME_FONT_${family.toUpperCase()}_BUDGET_EXCEEDED`);
  assert.match(font, /SIL Open Font License/, "THEME_FONT_LICENSE_NOTICE_REQUIRED");
  assert.doesNotMatch(font, /[^\x00-\x7f]/, "THEME_FONT_MUST_BE_ASCII");
  assert.doesNotMatch(contents.liquid, new RegExp(`font-${family}`), "THEME_FONTS_MUST_LOAD_LAZILY");
}
assert.match(contents.liquid, /data-cs-engine="\{\{ 'coordinate-studio-engine\.js' \| asset_url \}\}"/);
assert.doesNotMatch(contents.javascript, /CoordinateStudioFonts\.\w+\s*=/, "THEME_CONTROLLER_MUST_NOT_INLINE_FONTS");

console.log(JSON.stringify({
  passed: true,
  lazyGzip,
  rawBytes,
  gzipBytes,
  totalGzipBytes: Object.values(gzipBytes).reduce((total, bytes) => total + bytes, 0),
  budgets,
}));
