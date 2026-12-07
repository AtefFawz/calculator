import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { describe, it } from "node:test";

const root = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");
const manifest = JSON.parse(read("manifest.webmanifest"));
const pkg = JSON.parse(read("package.json"));
const serviceWorker = read("sw.js");
const html = read("index.html");

/** Width and height from a PNG header. */
function pngSize(path) {
  const buffer = readFileSync(new URL(path, root));
  assert.equal(buffer.subarray(1, 4).toString("ascii"), "PNG", `${path} is not a PNG`);
  return [buffer.readUInt32BE(16), buffer.readUInt32BE(20)];
}

describe("web app manifest", () => {
  it("is installable on phones", () => {
    assert.equal(manifest.display, "standalone");
    assert.ok(manifest.name && manifest.short_name);
    assert.ok(manifest.start_url && manifest.scope);
    assert.match(manifest.theme_color, /^#[0-9a-f]{6}$/i);
  });
  it("declares 192 and 512 icons plus a maskable icon, with real sizes", () => {
    const sizes = new Set(manifest.icons.map((icon) => icon.sizes));
    assert.ok(sizes.has("192x192") && sizes.has("512x512"));
    assert.ok(manifest.icons.some((icon) => icon.purpose === "maskable"));
    for (const icon of manifest.icons) {
      const [width, height] = icon.sizes.split("x").map(Number);
      assert.deepEqual(pngSize(icon.src), [width, height], icon.src);
    }
  });
  it("is linked from the page together with the touch icon", () => {
    assert.match(html, /rel="manifest" href="manifest\.webmanifest"/);
    assert.match(html, /rel="apple-touch-icon" href="icons\/apple-touch-icon\.png"/);
    assert.deepEqual(pngSize("icons/apple-touch-icon.png"), [180, 180]);
  });
});

describe("service worker", () => {
  const precache = [...(/const PRECACHE = \[([\s\S]*?)\];/.exec(serviceWorker)?.[1] ?? "").matchAll(/"([^"]+)"/g)].map(
    (m) => m[1] ?? "",
  );

  it("uses the package version so releases invalidate the cache", () => {
    assert.equal(/const VERSION = "([^"]+)"/.exec(serviceWorker)?.[1], pkg.version);
  });
  it("only precaches files that exist", () => {
    assert.ok(precache.length > 0);
    for (const file of precache) assert.ok(file === "./" || existsSync(new URL(file, root)), `${file} is missing`);
  });
  it("precaches every module and asset the page needs", () => {
    const required = [
      "index.html",
      "manifest.webmanifest",
      "styles/main.css",
      ...readdirSync(new URL("src/", root)).map((name) => `src/${name}`),
      ...manifest.icons.map((icon) => icon.src),
      "icons/apple-touch-icon.png",
    ];
    for (const file of required) assert.ok(precache.includes(file), `${file} is not precached`);
  });
});
