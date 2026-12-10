const send = (message) => new Promise((resolve) => chrome.runtime.sendMessage(message, (response) => {
    const runtimeError = chrome.runtime.lastError;
    resolve(runtimeError ? { ok: false, error: runtimeError.message || "Extension connection failed." } : (response || { ok: false, error: "Empty extension response." }));
  }));
const escape = (value = "") => String(value).replace(/[&<>'"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" }[char]));
const relativeTime = (iso) => { const sec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000)); return sec < 60 ? "just now" : sec < 3600 ? `${Math.floor(sec / 60)}m ago` : sec < 86400 ? `${Math.floor(sec / 3600)}h ago` : `${Math.floor(sec / 86400)}d ago`; };
const status = (value, kind = "") => { const node = document.querySelector("#status"); node.className = kind; node.textContent = value; };
let last = { groups: [] };

function actionButtons() { return '<button class="approve review-start" data-decision="approved">Approve</button><button class="deny review-start" data-decision="rejected">Deny</button>'; }
function locateItem(card) {
  const group = last.groups.find((entry) => entry.repo.owner === card.dataset.owner && entry.repo.name === card.dataset.repo);
  return group?.approvals.find((entry) => String(entry.id) === card.dataset.run);
}
function bindReviewActions(row) {
  row.querySelectorAll(".review-start").forEach((button) => button.addEventListener("click", () => {
    const decision = button.dataset.decision;
    row.dataset.decision = decision;
    row.innerHTML = `<span class="confirm-label">Confirm ${decision === "approved" ? "approval" : "denial"}?</span><span class="confirm-buttons"><button class="confirm" title="Confirm">✓</button><button class="cancel" title="Cancel">×</button></span>`;
    row.querySelector(".cancel").addEventListener("click", () => { row.innerHTML = actionButtons(); bindReviewActions(row); });
    row.querySelector(".confirm").addEventListener("click", () => submitReview(row));
  }));
}
async function submitReview(row) {
  const card = row.closest(".approval");
  const item = locateItem(card);
  const decision = row.dataset.decision;
  const selectable = item?.pending.filter((entry) => entry.current_user_can_approve) || [];
  if (!selectable.length || !decision) return;
  const confirm = row.querySelector(".confirm");
  confirm.disabled = true; confirm.textContent = "…";
  const result = await send({ type: "reviewDeployment", state: decision, sessionId: last.sessionId, owner: card.dataset.owner, repo: card.dataset.repo, runId: item.id, environmentIds: selectable.map((entry) => entry.environment.id) });
  if (!result?.ok) { row.innerHTML = actionButtons(); bindReviewActions(row); status(result?.error || "Deployment review failed.", "error"); return; }
  card.classList.add("approved");
  row.innerHTML = `<span class="approved-text">${decision === "approved" ? "✓ Approval submitted" : "× Deployment denied"}</span>`;
  status(decision === "approved" ? "Approval submitted. Refreshing the grouped queue shortly." : "Deployment denial submitted. Refreshing the grouped queue shortly.", decision === "approved" ? "success" : "");
}
function render(groups) {
  const holder = document.querySelector("#groups");
  if (!groups.length) { holder.innerHTML = '<div class="empty"><strong>All clear.</strong><p>No approval-ready deployments are waiting in the repositories this token can access.</p></div>'; return; }
  holder.innerHTML = groups.map(({ repo, approvals }) => `<section class="repo"><div class="repo-heading"><div><h2>${escape(repo.fullName)}</h2><span>${approvals.length} approval${approvals.length === 1 ? "" : "s"} waiting</span></div><a href="https://github.com/${escape(repo.fullName)}/actions" target="_blank">Open Actions ↗</a></div><div class="approval-list">${approvals.map((item) => { const envs = item.pending.map((pending) => pending.environment.name); const can = item.pending.some((pending) => pending.current_user_can_approve); return `<article class="approval" data-owner="${escape(repo.owner)}" data-repo="${escape(repo.name)}" data-run="${item.id}"><div><a class="run" target="_blank" href="${escape(item.htmlUrl)}">${escape(item.name)}</a><p>${escape(item.branch || "Unknown branch")} · ${relativeTime(item.createdAt)}</p></div><div class="meta"><span class="job">${escape(item.approvalJob?.name || "Approval job pending")}</span>${envs.map((env) => `<span class="env">${escape(env)}</span>`).join("")}</div>${can ? `<div class="review-actions">${actionButtons()}</div>` : '<span class="cannot">You cannot approve this deployment</span>'}</article>`; }).join("")}</div></section>`).join("");
  document.querySelectorAll(".review-actions").forEach(bindReviewActions);
}
async function load(force = false) {
  status(force ? "Refreshing accessible repositories…" : "Checking GitHub repositories…");
  document.querySelector("#refresh").disabled = true;
  const result = await send({ type: "globalApprovalQueue", force });
  document.querySelector("#refresh").disabled = false;
  if (!result?.ok) {
    if (["vault_locked", "session_changed", "invalid_token"].includes(result?.code)) { last = { groups: [] }; document.querySelector("#groups").replaceChildren(); }
    status(result?.error || "Could not load approvals.", "error"); return;
  }
  last = result; render(result.groups);
  const total = result.groups.reduce((count, group) => count + group.approvals.length, 0);
  const skipped = result.skippedRepos ? `; ${result.skippedRepos} unavailable repo${result.skippedRepos === 1 ? "" : "s"} skipped` : "";
  status(total ? `${total} approval${total === 1 ? "" : "s"} across ${result.groups.length} repos (${result.scannedRepos} accessible repositories scanned${result.cached ? ", cached" : ""}${skipped}).` : `No waiting approvals across ${result.scannedRepos} accessible repositories${result.cached ? " (cached)" : ""}${skipped}.`, total ? "success" : "");
}
document.querySelector("#settings").addEventListener("click", () => chrome.runtime.openOptionsPage());
document.querySelector("#refresh").addEventListener("click", () => load(true));
load();
