import { readFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { join } from "node:path";

const root = process.cwd();
const license = await readFile(join(root, "LICENSE.md"), "utf8");
const privacy = await readFile(join(root, "PRIVACY.md"), "utf8");
const security = await readFile(join(root, "SECURITY.md"), "utf8");
const blockers = [];
if (/does not yet have a public license|license status/i.test(license)) blockers.push("Choose a license and replace LICENSE.md with the full license text.");
if (/\bdraft\b|before public launch/i.test(privacy)) blockers.push("Finalize PRIVACY.md (remove draft wording and add publisher/contact/retention details).");
if (/has not yet been set up|should be added here/i.test(security)) blockers.push("Add a working private vulnerability-reporting contact to SECURITY.md.");
try {
  execFileSync("git", ["check-ignore", "-q", "PRIVACY.md"], { cwd: root, stdio: "ignore" });
  blockers.push("PRIVACY.md is ignored and would not be part of the release source.");
} catch {}
if (blockers.length) {
  console.error("Release blocked by publication-readiness checks:");
  for (const blocker of blockers) console.error(`- ${blocker}`);
  process.exit(1);
}
console.log("Release policy documents passed the readiness checks.");
