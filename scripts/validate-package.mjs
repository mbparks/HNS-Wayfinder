import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const manifest = JSON.parse(readFileSync(join(root, "manifest.json"), "utf8"));
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));

assert(manifest.manifest_version === 3, "Manifest must use version 3.");
assert(manifest.version === pkg.version, "Manifest and package versions must match.");
assert(!manifest.host_permissions?.includes("<all_urls>"), "Blanket host access is not allowed.");
assert(
  readFileSync(join(root, "lib/core.js"), "utf8").includes(`VERSION = "${manifest.version}"`),
  "Core and manifest versions must match."
);

const referenced = [
  manifest.background?.service_worker,
  manifest.action?.default_popup,
  manifest.options_page,
  ...Object.values(manifest.icons || {}),
  ...Object.values(manifest.action?.default_icon || {})
].filter(Boolean);

for (const relativePath of referenced) {
  assert(existsSync(join(root, relativePath)), `Manifest references missing file: ${relativePath}`);
}

for (const file of walk(root)) {
  if (extname(file) === ".js" || extname(file) === ".mjs") {
    execFileSync(process.execPath, ["--check", file], { stdio: "pipe" });
  }
  if (extname(file) === ".html") {
    const html = readFileSync(file, "utf8");
    assert(!/<script(?![^>]*\bsrc=)[^>]*>\s*\S/i.test(html), `Inline script found in ${file}`);
    assert(!/\son[a-z]+\s*=/i.test(html), `Inline event handler found in ${file}`);
  }
}

console.log(`Validated HNS Wayfinder v${manifest.version}: manifest, assets, scripts, and extension CSP.`);

function walk(directory) {
  return readdirSync(directory).flatMap((entry) => {
    if (entry === "node_modules") return [];
    const path = join(directory, entry);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}
