/**
 * Renders icons/icon.svg into the PNG sizes the web app manifest and iOS need.
 * Run `npm run icons` after editing the SVG; the PNGs are committed.
 */
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const dir = (name) =>
  fileURLToPath(new URL(`../icons/${name}`, import.meta.url));
const source = await readFile(dir("icon.svg"), "utf8");
const BACKGROUND = "#252d44";

/** Regular icon: the artwork as drawn. */
const regular = (size) =>
  sharp(Buffer.from(source), { density: (72 * size) / 512 }).resize(size, size);

/** Maskable icon: full-bleed background with the artwork inside the 80% safe zone. */
async function maskable(size) {
  const inner = Math.round(size * 0.74);
  const art = await regular(inner).png().toBuffer();
  return sharp({
    create: { width: size, height: size, channels: 4, background: BACKGROUND },
  }).composite([{ input: art, gravity: "center" }]);
}

/** iOS applies its own rounding, so the icon must be square and opaque. */
async function opaque(size) {
  const art = await regular(size).png().toBuffer();
  return sharp({
    create: { width: size, height: size, channels: 4, background: BACKGROUND },
  }).composite([{ input: art }]);
}

await regular(192).png().toFile(dir("icon-192.png"));
await regular(512).png().toFile(dir("icon-512.png"));
await (await maskable(512)).png().toFile(dir("icon-maskable-512.png"));
await (await opaque(180)).png().toFile(dir("apple-touch-icon.png"));
console.log("Icons written to icons/");
