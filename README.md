# Action Approval Tiles

A small, dependency-free WebExtension that adds a **Deployment approvals** dashboard to a GitHub repository's **Actions** page. It converts waiting, approval-ready deployment runs into responsive tiles so you can approve multiple workflows from one screen rather than opening each run detail page.

## What it does

- Detects up to 100 workflow runs in the repository's `waiting` state.
- Opens an all-repository approval dashboard from the extension icon; it scans every accessible repository, groups pending approvals by repository, and uses a five-minute in-memory cache for that cross-repository scan.
- Shows only runs with pending deployment environments that GitHub reports as approval-ready.
- Renders workflow, branch, actor, age, environment tags, a GitHub-style job map with dashed node connectors, the exact job/step names and statuses exposed for each run, and an amber approval-gate callout that identifies the next unfinished job and its protected environment. Job details start collapsed to keep the approval queue scannable.
- Uses GitHub’s current light/dark theme and lays tiles out in 440px-minimum columns, preventing a single approval tile from stretching across the entire screen while giving that card a 1200px-wide job-map workspace so normal deployment paths do not horizontally scroll.
- Offers **Approve** and **Deny** actions. Each converts inline to a Confirm label with ✓ / × controls, so the action can be confirmed or cancelled without a browser dialog.
- Auto-refreshes every 90 seconds only while the Actions tab is visible. Cached job details are reused unless GitHub reports that the workflow run changed, keeping API use low.
- Leaves GitHub's native permission, self-review, wait-timer, and protection-rule checks in force.

## Set up a GitHub token

1. In GitHub, create a **fine-grained personal access token**.
2. Limit its repository access to the repositories whose environments you approve.
3. Grant these repository permissions:
   - **Actions: Read-only**
   - **Deployments: Read and write**
4. Install the extension, open **Token settings**, paste the token, and save.

The token is stored in browser-local extension storage. It is used only for requests to `api.github.com` from this extension. Do not use a token with broader repository access than you need.

## Install in Chrome, Edge, Brave, or other Chromium browsers

1. Download or unzip this folder.
2. Visit `chrome://extensions` (or the browser's equivalent extensions page).
3. Enable **Developer mode**.
4. Choose **Load unpacked** and select this `action-approval-tiles` folder.
5. Open `https://github.com/OWNER/REPOSITORY/actions` and configure the token from the extension popup or Settings button.

## Install in Firefox

1. Open `about:debugging#/runtime/this-firefox`.
2. Choose **Load Temporary Add-on** and select `manifest.json` from this folder.
3. Add your token in the extension settings.

For a persistent release, package/sign the extension through Firefox's normal add-on distribution flow.

## Install in Safari (macOS)

Safari installs WebExtensions inside a small native Safari App wrapper. With Xcode and Safari's command-line tools installed, run this from the directory that contains this folder:

```bash
xcrun safari-web-extension-converter action-approval-tiles --project-location ./ActionApprovalTilesSafari --app-name "Action Approval Tiles"
```

Then open the generated Xcode project, choose your development team if prompted, build/run the app, and enable **Action Approval Tiles** in Safari → Settings → Extensions. Give it access to github.com when Safari asks.

## Use

1. Go to a repository's **Actions** page (not an individual run page).
2. The **Deployment approvals** dashboard appears at the top of the page.
3. Select **Approve & deploy** on any tile and confirm.
4. The tile changes to **Approval submitted**. Refresh to see the queue's latest state.

## Reliability and safety

- Read requests have a 15-second timeout and retry transient network and GitHub server failures with exponential backoff and jitter.
- The extension spaces API requests, limits concurrent work, honors GitHub rate-limit responses, and returns control instead of repeatedly retrying a long rate-limit wait.
- Deployment approvals and denials are **not automatically retried** after a timeout, avoiding an ambiguous duplicate mutation. The extension deduplicates equivalent in-flight and recently completed review submissions for 30 seconds.
- The all-repository dashboard is cached for five minutes; its manual Refresh button intentionally starts a new scan.

## Scope and limitations

- This version targets GitHub.com repository Actions pages: `github.com/<owner>/<repository>/actions`.
- It intentionally does not approve an entire organization across multiple repositories in a single click.
- A workflow that is `waiting` for a timer, custom protection rule, or a reviewer who is not you is shown only when GitHub exposes an approval-ready deployment for it.
- GitHub Enterprise Server hosts are not included in the manifest's host permissions. Add your enterprise host to `host_permissions` and update `background.js`'s API base if you need that deployment.

## Files

- `manifest.json` — Manifest V3 configuration, usable by Chromium browsers, Firefox, and Safari conversion.
- `content.js` / `tiles.css` — GitHub Actions dashboard injection and tile UI.
- `background.js` — GitHub API calls and approval actions.
- `options.*` — local token settings page.
- `popup.*` — compact extension popup.
