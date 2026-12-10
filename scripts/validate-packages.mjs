import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import path from "node:path";

const dist = path.resolve("dist");
const manifest = JSON.parse(await readFile("src/manifest.json", "utf8"));
const expectedFiles = [
  "manifest.json", "LICENSE.md", "background.js", "content.js", "dashboard.html", "dashboard.css", "dashboard.js",
  "ledger.html", "ledger.js", "options.html", "options.css", "options.js", "popup.html", "popup.css",
  "popup.js", "tiles.css", "vault.js", "icons/icon-16.png", "icons/icon-48.png", "icons/icon-128.png"
];
const archives = ["fast-approve-chromium.zip", "fast-approve-safari-temporary-source.zip"];
const hashLines = [];

for (const archive of archives) {
  const file = path.join(dist, archive);
  execFileSync("unzip", ["-tq", file]);
  const members = new Set(execFileSync("unzip", ["-Z1", file], { encoding: "utf8" }).trim().split("\n"));
  for (const member of expectedFiles) assert(members.has(member), `${archive} missing ${member}`);
  const packagedManifest = JSON.parse(execFileSync("unzip", ["-p", file, "manifest.json"], { encoding: "utf8" }));
  assert.equal(packagedManifest.version, manifest.version, `${archive} version mismatch`);
  assert.equal(packagedManifest.manifest_version, 3, `${archive} must be Manifest V3`);
  assert(![...members].some((member) => /(^|\/)(\.git|node_modules|test|\.github)(\/|$)/.test(member)), `${archive} contains development files`);
  if (archive.includes("safari")) assert(members.has("INSTALL-SAFARI.md"), "Safari source archive needs its install note");
  const digest = createHash("sha256").update(await readFile(file)).digest("hex");
  hashLines.push(`${digest}  ${archive}`);
}
const checksums = await readFile(path.join(dist, "SHA256SUMS.txt"), "utf8");
assert.equal(checksums.trim(), hashLines.join("\n"), "SHA256SUMS.txt does not match built archives");
const readme = await readFile("README.md", "utf8");
for (const archive of archives) assert(readme.includes(`/releases/latest/download/${archive}`), `README must link latest release asset ${archive}`);
assert(readme.includes("/releases/latest/download/SHA256SUMS.txt"), "README must link latest checksums");
const releaseManifest = JSON.parse(await readFile(path.join(dist, "release-manifest.json"), "utf8"));
assert.equal(releaseManifest.version, manifest.version);
assert.deepEqual(releaseManifest.packages, archives);
console.log(`Validated ${archives.length} browser packages for Fast Approve ${manifest.version}.`);
