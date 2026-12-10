(() => {
  const ROOT_ID = "action-approval-tiles-root";
  const AUTO_REFRESH_MS = 90_000;
  const runDetailCache = new Map();
  let loading = false;
  let cachedSessionId;
  let lastRefreshAt = 0;
  const route = () => {
    const match = location.pathname.match(/^\/([^/]+)\/([^/]+)\/actions(?:\/|$)/);
    return match ? { owner: match[1], repo: match[2] } : null;
  };
  const send = (message) => new Promise((resolve) => chrome.runtime.sendMessage(message, (response) => {
    const runtimeError = chrome.runtime.lastError;
    resolve(runtimeError ? { ok: false, error: runtimeError.message || "Extension connection failed." } : (response || { ok: false, error: "Empty extension response." }));
  }));
  const escape = (value = "") => String(value).replace(/[&<>'"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" }[char]));
  const relativeTime = (iso) => {
    const seconds = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
    if (seconds < 60) return "just now";
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
    return `${Math.floor(seconds / 86400)}d ago`;
  };
  const stateKind = (status, conclusion) => {
    const value = conclusion || status || "queued";
    if (["success", "completed"].includes(value)) return "success";
    if (["failure", "cancelled", "timed_out", "action_required", "startup_failure"].includes(value)) return "failure";
    if (["skipped", "neutral", "stale"].includes(value)) return "skipped";
    if (["in_progress", "running"].includes(value)) return "running";
    return "queued";
  };
  const statusIcon = (kind) => ({ success: "✓", failure: "×", skipped: "–", running: "●", queued: "○" }[kind] || "○");
  const label = (status, conclusion) => (conclusion || status || "queued").replaceAll("_", " ");
  const duration = (startedAt, completedAt) => {
    if (!startedAt) return "waiting";
    const seconds = Math.max(0, Math.round(((completedAt ? new Date(completedAt) : new Date()).getTime() - new Date(startedAt).getTime()) / 1000));
    if (seconds < 60) return `${seconds}s`;
    const minutes = Math.floor(seconds / 60);
    return seconds % 60 ? `${minutes}m ${seconds % 60}s` : `${minutes}m`;
  };
  const approvalTarget = (jobs) => jobs.find((job) => job.status !== "completed") || jobs.at(-1) || null;

  function removeDashboard() { document.getElementById(ROOT_ID)?.remove(); }

  function makeDashboard() {
    removeDashboard();
    const host = document.createElement("section");
    host.id = ROOT_ID;
    host.innerHTML = `
      <div class="aat-header">
        <div>
          <div class="aat-eyebrow">GitHub Actions · approval queue</div>
          <h2>Deployment approvals</h2>
          <p class="aat-subtitle">Exact job and step progress, plus approval controls, in one workspace.</p>
        </div>
        <div class="aat-header-actions">
          <button type="button" class="btn btn-sm" id="aat-settings">Settings</button>
          <button type="button" class="btn btn-sm btn-primary" id="aat-refresh">Refresh</button>
        </div>
      </div>
      <div class="aat-status" id="aat-status" aria-live="polite">Finding waiting workflows…</div>
      <div class="aat-grid" id="aat-grid"></div>
    `;
    const target = document.querySelector("main") || document.querySelector("[data-turbo-body]") || document.body;
    target.prepend(host);
    host.querySelector("#aat-settings").addEventListener("click", () => chrome.runtime.openOptionsPage());
    host.querySelector("#aat-refresh").addEventListener("click", () => load({ force: true }));
    return host;
  }

  function setStatus(message, kind = "") {
    const node = document.querySelector("#aat-status");
    if (node) { node.className = `aat-status ${kind}`; node.textContent = message; }
  }
  function setGrid(html, tileCount = 0) {
    const grid = document.querySelector("#aat-grid");
    if (!grid) return;
    grid.innerHTML = html;
    grid.classList.toggle("aat-grid-single", tileCount === 1);
  }

  function stepMarkup(step) {
    const kind = stateKind(step.status, step.conclusion);
    return `<li class="aat-run-step ${kind}" title="${escape(label(step.status, step.conclusion))}">
      <span class="aat-step-icon" aria-hidden="true">${statusIcon(kind)}</span>
      <span class="aat-run-step-name">${escape(step.name || "Unnamed step")}</span>
      <span class="aat-run-step-state">${escape(label(step.status, step.conclusion))}</span>
    </li>`;
  }

  function jobsMarkup(jobs) {
    if (!jobs?.length) return '<div class="aat-execution-unavailable">GitHub has not exposed job-step data for this run yet.</div>';
    const stepCount = jobs.reduce((total, job) => total + (job.steps?.length || 0), 0);
    return `<details class="aat-execution">
      <summary><span>Execution details</span><span class="aat-execution-count">${jobs.length} job${jobs.length === 1 ? "" : "s"} · ${stepCount} step${stepCount === 1 ? "" : "s"}</span></summary>
      <div class="aat-jobs">
        ${jobs.map((job) => {
          const kind = stateKind(job.status, job.conclusion);
          const steps = job.steps?.length ? `<ol class="aat-run-steps">${job.steps.map(stepMarkup).join("")}</ol>` : '<div class="aat-execution-unavailable">No individual steps available yet.</div>';
          return `<section class="aat-job">
            <div class="aat-job-heading ${kind}">
              <span class="aat-job-icon" aria-hidden="true">${statusIcon(kind)}</span>
              <span class="aat-job-name" title="${escape(job.name)}">${escape(job.name || "Unnamed job")}</span>
              <span class="aat-job-state">${escape(label(job.status, job.conclusion))}</span>
            </div>${steps}
          </section>`;
        }).join("")}
      </div>
    </details>`;
  }

  function jobFlowMarkup(jobs, pending) {
    if (!jobs?.length) return '<div class="aat-job-flow-unavailable">Job path will appear when GitHub exposes job data.</div>';
    const target = approvalTarget(jobs);
    const environmentNames = pending.map((item) => item.environment.name).join(", ");
    return `<div class="aat-job-flow-wrap">
      <div class="aat-job-flow" aria-label="Workflow job path">
        ${jobs.map((job, index) => {
          const kind = job === target ? "approval" : stateKind(job.status, job.conclusion);
          const connector = index < jobs.length - 1 ? '<i class="aat-job-connector" aria-hidden="true"></i>' : "";
          return `<div class="aat-job-flow-item ${kind}">
            <div class="aat-job-flow-node" title="${escape(job.name || "Unnamed job")} · ${escape(label(job.status, job.conclusion))}">
              <span class="aat-flow-icon" aria-hidden="true">${job === target ? "●" : statusIcon(kind)}</span>
              <span class="aat-flow-name">${escape(job.name || "Unnamed job")}</span>
              <span class="aat-flow-time">${escape(duration(job.started_at, job.completed_at))}</span>
            </div>${connector}
          </div>`;
        }).join("")}
      </div>
      ${target ? `<div class="aat-approval-gate"><span class="aat-gate-icon">●</span><span><strong>Approval gate:</strong> ${escape(target.name || "Unnamed job")} is waiting to deploy to <strong>${escape(environmentNames || "the protected environment")}</strong>.</span></div>` : ""}
    </div>`;
  }

  function card(run, pending, jobs) {
    const canApprove = pending.some((item) => item.current_user_can_approve);
    const envs = pending.map((item) => item.environment.name);
    const title = escape(run.name || run.display_title || "Workflow run");
    const branch = escape(run.head_branch || "Unknown branch");
    const actor = escape(run.actor?.login || "Unknown actor");
    const url = escape(run.html_url);
    return `
      <article class="aat-card" data-run-id="${run.id}">
        <div class="aat-card-top">
          <span class="aat-waiting"><span class="aat-dot"></span> Waiting for review</span>
          <a class="aat-run-link" href="${url}">Open run ↗</a>
        </div>
        <h3 title="${title}">${title}</h3>
        <p class="aat-meta"><span>${branch}</span><span>•</span><span>${actor}</span><span>•</span><span>${relativeTime(run.created_at)}</span></p>
        <div class="aat-environments">${envs.length ? envs.map((env) => `<span class="aat-env">${escape(env)}</span>`).join("") : '<span class="aat-env muted">Checking environments…</span>'}</div>
        ${jobFlowMarkup(jobs, pending)}
        ${jobsMarkup(jobs)}
        <div class="aat-card-footer">
          ${canApprove ? `<div class="aat-review-actions" data-run-id="${run.id}"><button type="button" class="btn btn-primary aat-review-start" data-decision="approved">Approve</button><button type="button" class="btn aat-deny aat-review-start" data-decision="rejected">Deny</button></div>` : `<span class="aat-notice">${pending.length ? "You cannot approve this deployment" : "No approval-ready environment found"}</span>`}
        </div>
      </article>`;
  }

  function reviewButtons() {
    return '<button type="button" class="btn btn-primary aat-review-start" data-decision="approved">Approve</button><button type="button" class="btn aat-deny aat-review-start" data-decision="rejected">Deny</button>';
  }

  function attachReviewControls(row, info) {
    row.querySelectorAll(".aat-review-start").forEach((button) => button.addEventListener("click", () => {
      const decision = button.dataset.decision;
      row.dataset.decision = decision;
      row.innerHTML = `<span class="aat-confirm-label">Confirm ${decision === "approved" ? "approval" : "denial"}?</span><span class="aat-confirm-buttons"><button type="button" class="btn btn-primary aat-confirm-review" title="Confirm">✓</button><button type="button" class="btn aat-cancel-review" title="Cancel">×</button></span>`;
      row.querySelector(".aat-cancel-review").addEventListener("click", () => { row.innerHTML = reviewButtons(); attachReviewControls(row, info); });
      row.querySelector(".aat-confirm-review").addEventListener("click", () => submitReview(info, row));
    }));
  }

  async function submitReview(info, row) {
    const { run, pending } = info;
    const selectable = pending.filter((item) => item.current_user_can_approve);
    const decision = row.dataset.decision;
    if (!selectable.length || !decision) return;
    const confirmButton = row.querySelector(".aat-confirm-review");
    confirmButton.disabled = true;
    confirmButton.textContent = "…";
    const result = await send({ type: "reviewDeployment", state: decision, sessionId: info.sessionId, owner: info.owner, repo: info.repo, runId: run.id, environmentIds: selectable.map((item) => item.environment.id) });
    if (!result?.ok) {
      row.innerHTML = reviewButtons();
      attachReviewControls(row, info);
      setStatus(result?.error || "Deployment review did not complete.", "error");
      return;
    }
    const tile = row.closest(".aat-card");
    tile.classList.add("approved");
    tile.querySelector(".aat-card-footer").innerHTML = `<span class="aat-approved">${decision === "approved" ? "✓ Approval submitted" : "× Deployment denied"}</span>`;
    setStatus(decision === "approved" ? "Approval submitted. GitHub will start the job when any other protection rules have passed." : "Deployment denial submitted.", decision === "approved" ? "success" : "warning");
  }

  async function load({ force = false, automatic = false } = {}) {
    const now = Date.now();
    if (loading || (automatic && now - lastRefreshAt < AUTO_REFRESH_MS)) return;
    const current = route();
    if (!current) return;
    loading = true;
    lastRefreshAt = now;
    try {
      makeDashboard();
      const token = await send({ type: "hasToken" });
      if (cachedSessionId !== token?.sessionId) runDetailCache.clear();
      cachedSessionId = token?.sessionId;
      if (!token?.hasToken) {
        setStatus(token?.hasVault ? "Your token vault is locked. Unlock it in Settings, then refresh." : "Add a fine-grained GitHub token in Settings.", "warning");
        setGrid('<div class="aat-empty"><strong>GitHub access required</strong><p>Open Settings to add or unlock your token.</p><button type="button" class="btn btn-primary" id="aat-open-settings">Open settings</button></div>');
        document.querySelector("#aat-open-settings")?.addEventListener("click", () => chrome.runtime.openOptionsPage());
        return;
      }
      setStatus("Loading up to 100 waiting workflow runs…");
      const result = await send({ type: "waitingRuns", ...current, sessionId: token.sessionId });
      if (!result?.ok) {
        setStatus(result?.error || "Could not load workflow runs.", "error");
        setGrid('<div class="aat-empty">Check the token’s repository access and permissions, then refresh.</div>');
        return;
      }
      const candidates = result.runs || [];
      const activeIds = new Set(candidates.map((run) => String(run.id)));
      for (const key of runDetailCache.keys()) if (!activeIds.has(key)) runDetailCache.delete(key);
      if (!candidates.length) {
        setStatus("No waiting approvals in this repository. Auto-refresh remains on every 90 seconds.", "success");
        setGrid('<div class="aat-empty"><strong>All clear.</strong><p>There are no workflow runs in the Waiting state right now.</p></div>');
        return;
      }
      setStatus(`Checking ${candidates.length} waiting workflow${candidates.length === 1 ? "" : "s"} for approval-ready environments…`);
      const details = await Promise.all(candidates.map(async (run) => {
        const key = String(run.id);
        const cached = runDetailCache.get(key);
        if (!force && cached?.updatedAt === run.updated_at) return { run, ...cached };
        const response = await send({ type: "pendingDeployments", ...current, sessionId: token.sessionId, runId: run.id });
        const cachedDetail = { updatedAt: run.updated_at, pending: response?.ok ? response.deployments : [], jobs: [], jobsLoaded: false };
        runDetailCache.set(key, cachedDetail);
        return { run, ...cachedDetail };
      }));
      const actionable = details.filter(({ pending }) => pending.length);
      if (!actionable.length) {
        setStatus("Waiting workflows found, but none are currently awaiting a reviewable deployment approval. Auto-refresh is on every 90 seconds.", "warning");
        setGrid('<div class="aat-empty">These workflows may be waiting for another protection rule or timer. Refresh in a moment.</div>');
        return;
      }
      setStatus(`Loading exact job and step progress for ${actionable.length} deployment approval${actionable.length === 1 ? "" : "s"}…`);
      const enriched = await Promise.all(actionable.map(async (item) => {
        if (!force && item.jobsLoaded) return item;
        const response = await send({ type: "runJobs", ...current, sessionId: token.sessionId, runId: item.run.id });
        const next = { ...item, jobs: response?.ok ? response.jobs : [], jobsLoaded: true };
        runDetailCache.set(String(item.run.id), { updatedAt: item.run.updated_at, pending: item.pending, jobs: next.jobs, jobsLoaded: true });
        return next;
      }));
      setStatus(`${enriched.length} deployment approval${enriched.length === 1 ? "" : "s"} waiting. Auto-refreshes every 90 seconds while this tab is visible.`);
      setGrid(enriched.map(({ run, pending, jobs }) => card(run, pending, jobs)).join(""), enriched.length);
      document.querySelectorAll(".aat-review-actions").forEach((row) => {
        const info = enriched.find(({ run }) => String(run.id) === row.dataset.runId);
        attachReviewControls(row, { ...info, ...current, sessionId: token.sessionId });
      });
    } finally {
      loading = false;
    }
  }

  let lastPath = "";
  function boot() {
    const current = route();
    if (!current) { removeDashboard(); return; }
    if (location.pathname !== lastPath) { lastPath = location.pathname; load(); }
  }
  function refreshWhenVisible() {
    if (document.visibilityState !== "visible" || !document.getElementById(ROOT_ID) || !route()) return;
    load({ automatic: true });
  }
  boot();
  new MutationObserver(boot).observe(document.documentElement, { childList: true, subtree: true });
  setInterval(refreshWhenVisible, AUTO_REFRESH_MS);
  document.addEventListener("visibilitychange", refreshWhenVisible);
})();
