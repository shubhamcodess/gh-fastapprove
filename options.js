const $ = (selector) => document.querySelector(selector);
const send = (message) => new Promise((resolve) => chrome.runtime.sendMessage(message, (response) => {
  const error = chrome.runtime.lastError;
  resolve(error ? { ok: false, error: error.message } : (response || { ok: false, error: "No response from Gateboard." }));
}));
const notice = (text, kind = "") => { const node = $("#notice"); node.className = kind; node.textContent = text; };
async function refreshStatus() {
  const result = await send({ type: "authStatus" });
  if (!result.ok) return notice(result.error, "error");
  $("#vault-state").textContent = result.unlocked ? "Vault unlocked for this browser session." : result.hasVault ? "Vault saved and locked. Enter your passphrase, then choose Unlock vault." : result.legacyTokenPresent ? "A legacy token was found. Enter it with a new passphrase to migrate it into the encrypted vault." : "No token vault has been configured.";
}
$("#save").addEventListener("click", async () => {
  const token = $("#token").value.trim(); const passphrase = $("#passphrase").value;
  if (!token || !passphrase) return notice("Enter both a token and a vault passphrase.", "error");
  const result = await send({ type: "savePatVault", token, passphrase });
  if (!result.ok) return notice(result.error, "error");
  $("#token").value = ""; $("#passphrase").value = ""; notice("Token encrypted and vault unlocked for this session.", "success"); refreshStatus();
});
$("#unlock").addEventListener("click", async () => {
  const passphrase = $("#passphrase").value;
  if (!passphrase) return notice("Enter your vault passphrase to unlock.", "error");
  const result = await send({ type: "unlockPatVault", passphrase });
  if (!result.ok) return notice(result.error, "error");
  $("#passphrase").value = ""; notice("Vault unlocked for this browser session.", "success"); refreshStatus();
});
$("#lock").addEventListener("click", async () => { await send({ type: "lockPatVault" }); notice("Vault locked."); refreshStatus(); });
$("#remove").addEventListener("click", async () => { if (!confirm("Remove the encrypted token vault from this browser?")) return; const result = await send({ type: "removePatVault" }); notice(result.ok ? "Token vault removed." : result.error, result.ok ? "success" : "error"); refreshStatus(); });
$("#save-service").addEventListener("click", async () => { const serviceUrl = $("#service-url").value.trim(); await chrome.storage.local.set({ githubAppServiceUrl: serviceUrl }); notice(serviceUrl ? "Service configuration saved. GitHub App sign-in is activated when the service is deployed." : "Service configuration cleared."); });
$("#view-ledger").addEventListener("click", () => chrome.tabs.create({ url: chrome.runtime.getURL("ledger.html") }));
chrome.storage.local.get("githubAppServiceUrl").then(({ githubAppServiceUrl = "" }) => { $("#service-url").value = githubAppServiceUrl; });
refreshStatus();
