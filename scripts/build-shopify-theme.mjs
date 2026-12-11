// Builds the theme app extension assets:
// - coordinate-studio.js: the eager storefront controller (terser-minified source).
// - coordinate-studio-engine.js: the shared layout/SVG engine, loaded on first use.
// - coordinate-studio-cart.js: the cart handoff, loaded when the shopper adds to cart.
// - coordinate-studio-areas.js: extra engraving areas, loaded only for products that have them.
// - coordinate-studio-font-<family>.js: one outline font each, loaded on first use.
// Every asset is emitted as pure ASCII: storefront CDNs may serve scripts without a
// charset, and a theme page without a UTF-8 declaration would otherwise misread glyph
// keys such as "°" and reject valid coordinates.
import { readFile, writeFile } from "node:fs/promises";

import { build } from "esbuild";
import { minify } from "terser";

const assets = "extensions/coordinate-studio/assets";

const controller = await minify(await readFile("scripts/shopify-theme/coordinate-studio.js", "utf8"), {
  compress: true,
  mangle: true,
  format: { ascii_only: true },
});
await writeFile(`${assets}/coordinate-studio.js`, controller.code);

const ascii = (text) => text.replace(/[^\x00-\x7f]/g, (char) => {
  const code = char.charCodeAt(0).toString(16).padStart(4, "0");
  return `\\u${code}`;
});

for (const [entry, output] of [
  ["engine.ts", "coordinate-studio-engine.js"],
  ["cart-entry.ts", "coordinate-studio-cart.js"],
  ["areas-entry.ts", "coordinate-studio-areas.js"],
]) {
  const bundle = await build({
    entryPoints: [`scripts/shopify-theme/${entry}`],
    bundle: true,
    format: "iife",
    minify: true,
    target: "es2020",
    legalComments: "none",
    charset: "ascii",
    tsconfig: "tsconfig.json",
    write: false,
  });
  await writeFile(`${assets}/${output}`, bundle.outputFiles[0].text);
}

for (const family of ["serif", "sans", "condensed"]) {
  const font = JSON.parse(await readFile(`lib/domain/typography/fonts/${family}.json`, "utf8"));
  const notice = `/* ${font.name}: ${font.license}. Source: ${font.source}. */\n`;
  await writeFile(
    `${assets}/coordinate-studio-font-${family}.js`,
    `${notice}(self.CoordinateStudioFonts=self.CoordinateStudioFonts||{}).${family}=${ascii(JSON.stringify(font))};\n`,
  );
}
