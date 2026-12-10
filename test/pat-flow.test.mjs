import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
globalThis.crypto ??= webcrypto;
const origin = "chrome-extension://fast-approve/";
const pat = "github_pat_mockCredentialForTestsOnly";
const passphrase = "a strong example passphrase";
const messages = [];
const requests = [];
let status = 200;
function storage(items = {}) {
  return { items, async get(keys) { return Object.fromEntries([keys].flat().map(key => [key, structuredClone(items[key])])); }, async set(values) { Object.assign(items, structuredClone(values)); }, async remove(keys) { for (const key of [keys].flat()) delete items[key]; } };
}
const local = storage({ token: "legacy-mock", githubAppServiceUrl: "unused", authMode: "github_app" });
const session = storage({ unlockedPat: "legacy-mock" });
globalThis.chrome = { storage: { local, session }, runtime: { id: "fast-approve", getURL: path => origin + path, onMessage: { addListener(fn) { messages.push(fn); } } } };
globalThis.fetch = async (url, options) => {
  requests.push({ url, authorization: options.headers.Authorization, method: options.method, redirect: options.redirect });
  return Response.json(url.endsWith("/user") ? (status === 200 ? { login: "octocat" } : { message: "Bad credentials" }) : [], { status });
};
await import("../src/background.js");
const send = (type, fields = {}, url = origin + "options.html") => new Promise(resolve => messages[0]({ type, ...fields }, { id: "fast-approve", url }, resolve));

test("PAT settings: verify, encrypt, preserve on failure, isolate queues, expire, remove", async () => {
  const denied = await send("savePatVault", { token: pat, passphrase }, "https://github.com/test/repo/actions");
  assert.equal(denied.ok, false);
  assert.equal(requests.length, 0);
  const saved = await send("savePatVault", { token: pat, passphrase });
  assert.equal(saved.ok, true);
  assert.equal(saved.login, "octocat");
  assert.equal(local.items.token, undefined);
  assert.equal(session.items.unlockedPat, undefined);
  assert.equal(local.items.githubAppServiceUrl, undefined);
  assert.equal(JSON.stringify(local.items).includes(pat), false);
  assert.equal(JSON.stringify(saved).includes(pat), false);
  assert.deepEqual(requests[0], { url: "https://api.github.com/user", authorization: `Bearer ${pat}`, method: undefined, redirect: "error" });
  const oldVault = structuredClone(local.items.patVault);
  const queue = await send("globalApprovalQueue");
  assert.equal(queue.ok, true);
  status = 401;
  assert.equal((await send("savePatVault", { token: pat + "Rejected", passphrase })).code, "invalid_token");
  assert.deepEqual(local.items.patVault, oldVault);
  status = 200;
  assert.equal((await send("lockPatVault")).unlocked, false);
  assert.equal((await send("globalApprovalQueue")).code, "vault_locked");
  assert.equal((await send("unlockPatVault", { passphrase: "wrong password" })).ok, false);
  const unlocked = await send("unlockPatVault", { passphrase });
  assert.equal(unlocked.ok, true);
  assert.notEqual(unlocked.sessionId, saved.sessionId);
  const beforeReview = requests.length;
  assert.equal((await send("reviewDeployment", { state: "approved", sessionId: queue.sessionId, owner: "test", repo: "repo", runId: 1, environmentIds: [2] })).code, "session_changed");
  assert.equal(requests.length, beforeReview);
  session.items.patSession.expiresAt = Date.now() - 1;
  assert.equal((await send("globalApprovalQueue")).code, "vault_locked");
  assert.equal((await send("removePatVault")).hasVault, false);
  assert.equal(session.items.patSession, undefined);
});
