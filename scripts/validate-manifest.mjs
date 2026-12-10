import { readFile, access } from "node:fs/promises";
const manifest = JSON.parse(await readFile("manifest.json", "utf8"));
if (manifest.manifest_version !== 3) throw new Error("Manifest V3 is required.");
if (!manifest.background?.type || manifest.background.type !== "module") throw new Error("Background must run as an ES module.");
for (const file of ["background.js", "content.js", "dashboard.js", "options.js", "ledger.js", "vault.js"]) await access(file);
for (const path of Object.values(manifest.icons || {})) await access(path);
console.log(`Manifest v${manifest.version} validated.`);
