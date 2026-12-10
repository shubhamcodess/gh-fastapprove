import { createVault, openVault } from "./vault.js";

const API_VERSION = "2022-11-28";
const GLOBAL_QUEUE_TTL_MS = 5 * 60 * 1000;
const REVIEW_RESULT_TTL_MS = 30 * 1000;
const REQUEST_TIMEOUT_MS = 15 * 1000;
const MAX_READ_ATTEMPTS = 3;
const REQUEST_CONCURRENCY = 3;
const REQUEST_SPACING_MS = 120;

let globalQueueCache = null;
let globalQueueInFlight = null;
const reviewInFlight = new Map();
const recentReviews = new Map();
const requestQueue = [];
let activeRequests = 0;
let nextRequestStartAt = 0;
let requestPumpTimer = null;

class GitHubApiError extends Error {
  constructor(message, { status = 0, retryAt = null, code = "github_api_error" } = {}) {
    super(message);
    this.name = "GitHubApiError";
    this.status = status;
    this.retryAt = retryAt;
    this.code = code;
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const jitter = (base) => base + Math.floor(Math.random() * 250);

function apiHeaders(token, json = false) {
  const headers = { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": API_VERSION };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (json) headers["Content-Type"] = "application/json";
  return headers;
}
let unlockedPat = null;
async function setUnlockedPat(token) {
  unlockedPat = token || null;
  if (chrome.storage.session) {
    if (token) await chrome.storage.session.set({ unlockedPat: token });
    else await chrome.storage.session.remove("unlockedPat");
  }
}
async function getUnlockedPat() {
  if (unlockedPat) return unlockedPat;
  if (chrome.storage.session) {
    const { unlockedPat: sessionToken = "" } = await chrome.storage.session.get("unlockedPat");
    unlockedPat = sessionToken || null;
  }
  return unlockedPat;
}
async function authSettings() { return chrome.storage.local.get(["authMode", "patVault"]); }
async function storedToken() {
  const { authMode = "pat" } = await authSettings();
  if (authMode === "github_app") throw new GitHubApiError("GitHub App sign-in needs a configured Gateboard service. Open Settings to connect one.", { code: "github_app_not_configured" });
  const token = await getUnlockedPat();
  if (!token) throw new GitHubApiError("Your encrypted PAT vault is locked. Open Settings and unlock it to continue.", { code: "vault_locked" });
  return token;
}
async function vaultStatus() {
  const { patVault, authMode = "pat" } = await authSettings();
  const { token: legacyToken = "" } = await chrome.storage.local.get("token");
  return { authMode, hasVault: Boolean(patVault), unlocked: Boolean(await getUnlockedPat()), legacyTokenPresent: Boolean(legacyToken) };
}
async function recordLedger(entry) {
  const { ledger = [] } = await chrome.storage.local.get("ledger");
  const next = [{ id: crypto.randomUUID(), at: new Date().toISOString(), ...entry }, ...ledger].slice(0, 500);
  await chrome.storage.local.set({ ledger: next });
}

function pumpRequests() {
  if (requestPumpTimer) { clearTimeout(requestPumpTimer); requestPumpTimer = null; }
  while (activeRequests < REQUEST_CONCURRENCY && requestQueue.length) {
    const now = Date.now();
    const availableAt = nextRequestStartAt;
    if (availableAt > now) {
      requestPumpTimer = setTimeout(pumpRequests, availableAt - now);
      return;
    }
    const resolve = requestQueue.shift();
    activeRequests += 1;
    nextRequestStartAt = Date.now() + REQUEST_SPACING_MS;
    resolve(() => { activeRequests -= 1; pumpRequests(); });
  }
}
function acquireRequestSlot() {
  return new Promise((resolve) => { requestQueue.push(resolve); pumpRequests(); });
}
function parseRetryAt(response) {
  const retryAfter = Number(response.headers.get("retry-after"));
  if (Number.isFinite(retryAfter) && retryAfter > 0) return Date.now() + retryAfter * 1000;
  const reset = Number(response.headers.get("x-ratelimit-reset"));
  return Number.isFinite(reset) && reset > 0 ? reset * 1000 : Date.now() + 60_000;
}
function observeRateLimit(_response) {
  // Rate-limit responses are handled explicitly below. Successful calls remain queued at a safe pace.
}

async function requestGithub(url, options = {}, { retryable = true } = {}) {
  const attempts = retryable ? MAX_READ_ATTEMPTS : 1;
  let latestError = null;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const release = await acquireRequestSlot();
    let response;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
      try { response = await fetch(url, { ...options, signal: controller.signal }); }
      finally { clearTimeout(timeout); }
    } catch (error) {
      latestError = new GitHubApiError(error.name === "AbortError" ? "GitHub request timed out. Please retry." : "Could not reach GitHub. Please retry.", { code: error.name === "AbortError" ? "timeout" : "network" });
      release();
      if (attempt < attempts - 1) { await sleep(jitter(500 * (2 ** attempt))); continue; }
      throw latestError;
    }
    release();
    observeRateLimit(response);
    if (response.ok) return response;
    const body = await response.json().catch(() => null);
    const message = body?.message || `GitHub API returned ${response.status}.`;
    const throttled = response.status === 429 || (response.status === 403 && (response.headers.get("x-ratelimit-remaining") === "0" || /rate limit/i.test(message)));
    if (throttled) {
      const retryAt = parseRetryAt(response);
      latestError = new GitHubApiError(`GitHub rate limit reached. Try again after ${new Date(retryAt).toLocaleTimeString()}.`, { status: response.status, retryAt, code: "rate_limited" });
      // Retry only very short server-directed waits; long waits should return control to the user.
      if (retryable && attempt < attempts - 1 && retryAt - Date.now() <= 8_000) { await sleep(Math.max(0, retryAt - Date.now())); continue; }
      throw latestError;
    }
    if (retryable && response.status >= 500 && attempt < attempts - 1) { latestError = new GitHubApiError(message, { status: response.status }); await sleep(jitter(500 * (2 ** attempt))); continue; }
    throw new GitHubApiError(message, { status: response.status });
  }
  throw latestError || new GitHubApiError("GitHub request failed.");
}

async function githubResponse(path, options = {}, requestOptions = {}) {
  const token = await storedToken();
  if (!token) throw new GitHubApiError("Unlock or add a GitHub token in the extension settings to load private deployments.", { code: "missing_token" });
  const response = await requestGithub(`https://api.github.com${path}`, { ...options, headers: { ...apiHeaders(token, Boolean(options.body)), ...(options.headers || {}) } }, requestOptions);
  return { body: await response.json().catch(() => null), response };
}
async function github(path, options = {}, requestOptions = {}) { return (await githubResponse(path, options, requestOptions)).body; }
async function mapLimit(items, limit, mapper) {
  const results = new Array(items.length); let cursor = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) { const index = cursor++; results[index] = await mapper(items[index], index); }
  }));
  return results;
}
async function accessibleRepos() {
  const repos = [];
  for (let page = 1; ; page += 1) {
    const { body, response } = await githubResponse(`/user/repos?per_page=100&page=${page}&sort=updated&direction=desc&affiliation=owner,collaborator,organization_member`);
    repos.push(...body);
    if (!response.headers.get("link")?.includes('rel="next"')) break;
  }
  return repos;
}
function approvalJob(jobs) { return jobs.find((job) => job.status !== "completed") || jobs.at(-1) || null; }

async function scanGlobalApprovalQueue() {
  const repos = await accessibleRepos();
  let skippedRepos = 0;
  const perRepo = await mapLimit(repos, 3, async (repo) => {
    try {
      const base = `/repos/${encodeURIComponent(repo.owner.login)}/${encodeURIComponent(repo.name)}`;
      const waiting = await github(`${base}/actions/runs?status=waiting&per_page=100`);
      const runs = waiting.workflow_runs || [];
      if (!runs.length) return null;
      const candidates = await mapLimit(runs, 3, async (run) => {
        const pending = await github(`${base}/actions/runs/${run.id}/pending_deployments`);
        if (!pending.length) return null;
        const jobsData = await github(`${base}/actions/runs/${run.id}/jobs?per_page=100`);
        const job = approvalJob(jobsData.jobs || []);
        return { id: run.id, name: run.name || run.display_title || "Workflow run", htmlUrl: run.html_url, branch: run.head_branch, createdAt: run.created_at, pending, approvalJob: job ? { name: job.name, status: job.status, conclusion: job.conclusion } : null };
      });
      const approvals = candidates.filter(Boolean);
      return approvals.length ? { repo: { owner: repo.owner.login, name: repo.name, fullName: repo.full_name, private: repo.private }, approvals } : null;
    } catch (error) {
      if (error.code === "rate_limited") throw error;
      skippedRepos += 1;
      return null;
    }
  });
  return { groups: perRepo.filter(Boolean), scannedRepos: repos.length, skippedRepos, generatedAt: new Date().toISOString() };
}
async function globalApprovalQueue(force = false) {
  if (!force && globalQueueCache && Date.now() < globalQueueCache.expiresAt) return { ...globalQueueCache.data, cached: true };
  if (globalQueueInFlight) return globalQueueInFlight;
  globalQueueInFlight = (async () => {
    const data = await scanGlobalApprovalQueue();
    globalQueueCache = { expiresAt: Date.now() + GLOBAL_QUEUE_TTL_MS, data };
    return { ...data, cached: false };
  })();
  try { return await globalQueueInFlight; } finally { globalQueueInFlight = null; }
}
async function submitReview({ owner, repo, runId, environmentIds, state, comment }) {
  if (!["approved", "rejected"].includes(state)) throw new GitHubApiError("Choose approved or rejected for a deployment review.", { code: "invalid_review" });
  if (!Array.isArray(environmentIds) || !environmentIds.length) throw new GitHubApiError("No approval-ready environment was selected.", { code: "invalid_review" });
  const uniqueIds = [...new Set(environmentIds.map(Number).filter(Number.isFinite))];
  if (!uniqueIds.length) throw new GitHubApiError("The deployment environment IDs are invalid.", { code: "invalid_review" });
  const key = `${owner}/${repo}/${runId}/${state}/${uniqueIds.sort((a, b) => a - b).join(",")}`;
  const recent = recentReviews.get(key);
  if (recent && recent.expiresAt > Date.now()) return { ...recent.result, idempotent: true };
  if (reviewInFlight.has(key)) return reviewInFlight.get(key);
  const review = (async () => {
    // Do not auto-retry mutations: a timeout can mean GitHub completed the review already.
    await recordLedger({ type: "deployment_review_requested", owner, repo, runId, environmentIds: uniqueIds, state });
    const result = await github(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/actions/runs/${encodeURIComponent(runId)}/pending_deployments`, { method: "POST", body: JSON.stringify({ environment_ids: uniqueIds, state, comment: comment || (state === "approved" ? "Approved from Gateboard" : "Rejected from Gateboard") }) }, { retryable: false });
    await recordLedger({ type: "deployment_review_submitted", owner, repo, runId, environmentIds: uniqueIds, state });
    globalQueueCache = null;
    const payload = { result };
    recentReviews.set(key, { result: payload, expiresAt: Date.now() + REVIEW_RESULT_TTL_MS });
    return payload;
  })();
  reviewInFlight.set(key, review);
  try { return await review; } finally { reviewInFlight.delete(key); }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  (async () => {
    if (message.type === "authStatus") { sendResponse({ ok: true, ...(await vaultStatus()) }); return; }
    if (message.type === "hasToken") { const status = await vaultStatus(); sendResponse({ ok: true, hasToken: status.authMode === "pat" && status.unlocked }); return; }
    if (message.type === "savePatVault") { const vault = await createVault(message.token, message.passphrase); await setUnlockedPat(message.token.trim()); await chrome.storage.local.set({ patVault: vault, authMode: "pat" }); await chrome.storage.local.remove("token"); await recordLedger({ type: "pat_vault_saved" }); sendResponse({ ok: true }); return; }
    if (message.type === "unlockPatVault") { const { patVault } = await authSettings(); await setUnlockedPat(await openVault(patVault, message.passphrase)); await recordLedger({ type: "pat_vault_unlocked" }); sendResponse({ ok: true }); return; }
    if (message.type === "lockPatVault") { await setUnlockedPat(null); sendResponse({ ok: true }); return; }
    if (message.type === "removePatVault") { await setUnlockedPat(null); await chrome.storage.local.remove(["patVault", "token"]); await recordLedger({ type: "pat_vault_removed" }); sendResponse({ ok: true }); return; }
    if (message.type === "ledger") { const { ledger = [] } = await chrome.storage.local.get("ledger"); sendResponse({ ok: true, ledger }); return; }
    if (message.type === "waitingRuns") { const { owner, repo } = message; const data = await github(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/actions/runs?status=waiting&per_page=100`); sendResponse({ ok: true, runs: data.workflow_runs || [] }); return; }
    if (message.type === "pendingDeployments") { const { owner, repo, runId } = message; const deployments = await github(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/actions/runs/${encodeURIComponent(runId)}/pending_deployments`); sendResponse({ ok: true, deployments }); return; }
    if (message.type === "runJobs") { const { owner, repo, runId } = message; const data = await github(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/actions/runs/${encodeURIComponent(runId)}/jobs?per_page=100`); sendResponse({ ok: true, jobs: data.jobs || [] }); return; }
    if (message.type === "globalApprovalQueue") { sendResponse({ ok: true, ...(await globalApprovalQueue(Boolean(message.force))) }); return; }
    if (message.type === "reviewDeployment" || message.type === "approve") {
      const state = message.type === "approve" ? "approved" : message.state;
      const response = await submitReview({ ...message, state });
      sendResponse({ ok: true, ...response }); return;
    }
    sendResponse({ ok: false, error: "Unknown request." });
  })().catch((error) => sendResponse({ ok: false, error: error.message || "Unexpected extension error.", code: error.code || "unknown" }));
  return true;
});
