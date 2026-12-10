const $ = (selector) => document.querySelector(selector);
const send = (message) => new Promise((resolve) => chrome.runtime.sendMessage(message, (response) => {
  const error = chrome.runtime.lastError;
  resolve(error ? { ok: false, error: error.message } : (response || { ok: false, error: "No response from Fast Approve." }));
}));
const notice = (text, kind = "") => { const node = $("#notice"); node.className = kind; node.textContent = text; };
let expiryTimer;
function render(state) {
  clearTimeout(expiryTimer);
  $("#vault-state").textContent = state.unlocked
    ? `Connected as @${state.login}. Vault locks at ${new Date(state.expiresAt).toLocaleTimeString()}${state.memoryOnly ? " or when the extension background stops" : " or when the browser closes"}.`
    : state.hasVault ? "Vault locked. Unlock it below to review deployments." : "No encrypted token is saved.";
  $("#unlock-form").hidden = !state.hasVault || state.unlocked;
  $("#lock").hidden = !state.unlocked;
  $("#remove").hidden = !state.hasVault;
  $("#legacy-note").hidden = $("#clear-legacy").hidden = !state.legacyTokenPresent;
  $("#save-heading").textContent = state.hasVault ? "Replace saved token" : "Add a token";
  if (state.unlocked) expiryTimer = setTimeout(refreshStatus, Math.max(0, state.expiresAt - Date.now()));
}
async function refreshStatus() {
  const result = await send({ type: "authStatus" });
  if (result.ok) render(result);
  else notice(result.error, "error");
}
let busy = false;
async function act(message, success) {
  if (busy) return;
  busy = true;
  const buttons = [...document.querySelectorAll("button")];
  buttons.forEach((button) => { button.disabled = true; });
  notice("Working…");
  try {
    const result = await send(message);
    if (result.ok) render(result);
    notice(result.ok ? success : result.error, result.ok ? "success" : "error");
  } finally {
    busy = false;
    buttons.forEach((button) => { button.disabled = false; });
  }
}
$("#save-form").addEventListener("submit", (event) => {
  event.preventDefault();
  if (busy) return;
  const token = $("#token").value, passphrase = $("#passphrase").value;
  event.currentTarget.reset();
  act({ type: "savePatVault", token, passphrase }, "Token verified, encrypted, and saved. Refresh your approval dashboard.");
});
$("#unlock-form").addEventListener("submit", (event) => {
  event.preventDefault();
  if (busy) return;
  const passphrase = $("#unlock-passphrase").value;
  event.currentTarget.reset();
  act({ type: "unlockPatVault", passphrase }, "Vault unlocked. Refresh your approval dashboard.");
});
$("#lock").addEventListener("click", () => act({ type: "lockPatVault" }, "Vault locked."));
$("#remove").addEventListener("click", () => {
  if (confirm("Remove the saved token from this browser? This does not revoke it in GitHub.")) act({ type: "removePatVault" }, "Saved token removed.");
});
$("#clear-legacy").addEventListener("click", () => act({ type: "clearLegacyPat" }, "Old plaintext token removed."));
$("#view-ledger").addEventListener("click", () => chrome.tabs.create({ url: chrome.runtime.getURL("ledger.html") }));
refreshStatus();
