import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile, copyFile, utimes } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");
const manifest = JSON.parse(await readFile(path.join(root, "src", "manifest.json"), "utf8"));
const pkg = JSON.parse(await readFile(path.join(root, "package.json"), "utf8"));
const lock = JSON.parse(await readFile(path.join(root, "package-lock.json"), "utf8"));
const expectedVersion = `v${manifest.version}`;
const tagArg = process.argv.find((arg) => arg.startsWith("--tag="))?.slice("--tag=".length)
  || (process.argv.indexOf("--tag") >= 0 ? process.argv[process.argv.indexOf("--tag") + 1] : undefined);
if (pkg.version !== manifest.version || lock.version !== manifest.version || lock.packages?.[""]?.version !== manifest.version) {
  throw new Error("package.json, package-lock.json, and manifest.json versions must match.");
}
if (tagArg && tagArg !== expectedVersion) throw new Error(`Release tag ${tagArg} does not match manifest version ${manifest.version}.`);

const extensionFiles = [
  "manifest.json", "background.js", "content.js", "dashboard.html", "dashboard.css", "dashboard.js",
  "ledger.html", "ledger.js", "options.html", "options.css", "options.js", "popup.html", "popup.css",
  "popup.js", "tiles.css", "vault.js", "icons"
];

await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });
const stageRoot = await mkdtemp(path.join(tmpdir(), "fast-approve-package-"));
const checksums = [];

async function buildArchive(name, extraFiles = {}) {
  const stage = path.join(stageRoot, name);
  await mkdir(stage, { recursive: true });
  for (const relative of extensionFiles) {
    const source = path.join(root, "src", relative);
    const target = path.join(stage, relative);
    const entries = await readdir(source).catch(() => null);
    if (entries) {
      await mkdir(target, { recursive: true });
      for (const entry of entries.sort()) await copyFile(path.join(source, entry), path.join(target, entry));
    } else {
      await copyFile(source, target);
    }
  }
  await copyFile(path.join(root, "LICENSE.md"), path.join(stage, "LICENSE.md"));
  for (const [relative, content] of Object.entries(extraFiles)) {
    await writeFile(path.join(stage, relative), content);
  }
  // Normalize mtimes and entry order so identical tagged source produces stable ZIP hashes.
  const fixedTime = new Date(Date.UTC(2020, 0, 1, 0, 0, 0));
  async function normalizeTimes(directory) {
    for (const entry of (await readdir(directory)).sort()) {
      const entryPath = path.join(directory, entry);
      const stat = await import("node:fs/promises").then(({ stat }) => stat(entryPath));
      if (stat.isDirectory()) await normalizeTimes(entryPath);
      await utimes(entryPath, fixedTime, fixedTime);
    }
    await utimes(directory, fixedTime, fixedTime);
  }
  await normalizeTimes(stage);
  const archiveName = `${name}.zip`;
  const archivePath = path.join(dist, archiveName);
  execFileSync("zip", ["-X", "-q", "-r", archivePath, ...extensionFiles, "LICENSE.md", ...Object.keys(extraFiles)], { cwd: stage });
  execFileSync("unzip", ["-tq", archivePath]);
  const bytes = await readFile(archivePath);
  checksums.push(`${createHash("sha256").update(bytes).digest("hex")}  ${archiveName}`);
  return { archiveName, archivePath };
}

try {
  const chromium = await buildArchive("fast-approve-chromium");
  const safari = await buildArchive("fast-approve-safari-temporary-source", {
    "INSTALL-SAFARI.md": `# Safari temporary extension\n\nThis is the Fast Approve web-extension source for local Safari testing; it is not a signed Safari app or App Store package. Extract this archive, enable Safari web developer features, then use Safari Settings → Developer → Add Temporary Extension and choose the extracted folder containing manifest.json. Temporary extensions are removed when Safari quits or after 24 hours. For persistent distribution, this source must be packaged in a signed Safari app using Xcode.\n`
  });
  await writeFile(path.join(dist, "SHA256SUMS.txt"), `${checksums.join("\n")}\n`);
  await writeFile(path.join(dist, "release-manifest.json"), JSON.stringify({ name: manifest.name, version: manifest.version, packages: [chromium.archiveName, safari.archiveName] }, null, 2) + "\n");
  console.log(`Packaged Fast Approve ${manifest.version}: ${chromium.archiveName}, ${safari.archiveName}`);
} finally {
  await rm(stageRoot, { recursive: true, force: true });
}
