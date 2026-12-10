import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
globalThis.crypto ??= webcrypto;
globalThis.btoa ??= (value) => Buffer.from(value, "binary").toString("base64");
globalThis.atob ??= (value) => Buffer.from(value, "base64").toString("binary");
const { createVault, openVault } = await import("../src/vault.js");

test("vault round-trips a token without plaintext fields", async () => {
  const vault = await createVault("github_pat_example", "correct horse battery staple");
  assert.equal(vault.version, 1);
  assert.equal(vault.algorithm, "AES-GCM");
  assert.equal(JSON.stringify(vault).includes("github_pat_example"), false);
  assert.equal(await openVault(vault, "correct horse battery staple"), "github_pat_example");
});

test("vault rejects an incorrect passphrase", async () => {
  const vault = await createVault("github_pat_example", "passphrase one");
  await assert.rejects(() => openVault(vault, "passphrase two"), /Incorrect vault passphrase/);
});
