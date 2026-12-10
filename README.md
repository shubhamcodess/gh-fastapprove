# Fast Approve

**One queue for GitHub Actions deployment approvals.**

Fast Approve is a browser extension for release reviewers. See which deployments need a decision, inspect the workflow’s progress, and approve or deny without opening every run. Use the toolbar dashboard for a queue grouped by repository, or stay on a repository’s Actions page for a closer look.

[Download](#download) · [Install](#install) · [Set up your token](#connect-to-github) · [Security](SECURITY.md) · [Changelog](CHANGELOG.md)

![Illustrated Fast Approve preview: grouped deployment approvals and inline confirmation](docs/assets/fast-approve.svg)

[![CI](https://github.com/shubhamcodess/gh-fastapprove/actions/workflows/ci.yml/badge.svg)](https://github.com/shubhamcodess/gh-fastapprove/actions/workflows/ci.yml)

> **Release links are prepared for `shubhamcodess/gh-fastapprove`.** The repository is set up; these links become downloadable after the first GitHub Release is published.

> **Development preview:** Install from source. This repository does not provide a signed store build. Fast Approve is an independent project, not affiliated with GitHub.

## Table of contents

- [Features](#features)
- [Download](#download)
- [Install](#install)
- [Connect to GitHub](#connect-to-github)
- [Review a deployment](#review-a-deployment)
- [Security and privacy](#security-and-privacy)
- [Troubleshooting](#troubleshooting)
- [Development](#development)
- [Project policies](#project-policies)

## Features

| Feature | What you get |
| --- | --- |
| **Cross-repository queue** | Open Fast Approve from the toolbar on any page. Pending deployments are grouped by repository, within the visibility of your GitHub token. |
| **Repository view** | See review tiles directly on a GitHub Actions page, including environment, workflow, branch, and job status. Expand **Execution details** for the steps GitHub reports. |
| **Inline decisions** | Choose **Approve** or **Deny**, then confirm with **✓** or cancel with **×**. Nothing is submitted until you confirm. |
| **Local activity** | Review recent Fast Approve activity from **Token settings → Open local activity ledger**. This is a local record, not an organization audit log. |
| **No Fast Approve account** | Connect directly to GitHub with a fine-grained personal access token (PAT), encrypted at rest in your browser. No Fast Approve backend is required. |

## Download

Release downloads always point to the **latest published GitHub release**; the tag/version is resolved by GitHub, so the README does not need editing for every release. The CI and release workflow details are in the [release guide](docs/RELEASING.md).

| Browser/package | Download | What it is |
| --- | --- | --- |
| **Chrome, Edge, Brave (Chromium)** | [Download Fast Approve for Chromium](https://github.com/shubhamcodess/gh-fastapprove/releases/latest/download/fast-approve-chromium.zip) | Chromium extension ZIP with `manifest.json` at archive root; suitable for local loading and store submission after the applicable review. |
| **Safari (temporary development install)** | [Download Safari temporary-extension source](https://github.com/shubhamcodess/gh-fastapprove/releases/latest/download/fast-approve-safari-temporary-source.zip) | Source bundle for Safari’s **Add Temporary Extension…** developer workflow. This is not a signed Safari app or persistent App Store package. |
| **Checksums** | [Download SHA-256 checksums](https://github.com/shubhamcodess/gh-fastapprove/releases/latest/download/SHA256SUMS.txt) | Verify downloaded ZIP integrity. |

Every CI run also uploads these files as a short-lived [workflow artifact](https://github.com/shubhamcodess/gh-fastapprove/actions/workflows/ci.yml), including pull requests. Release assets are created when a matching `vMAJOR.MINOR.PATCH` tag is pushed and all verification and publication-readiness checks pass. See the [latest release notes](https://github.com/shubhamcodess/gh-fastapprove/releases/latest).

## Install

### Chrome, Edge, or Brave

1. Download and extract [the latest Chromium ZIP](https://github.com/shubhamcodess/gh-fastapprove/releases/latest/download/fast-approve-chromium.zip).
2. Open `chrome://extensions`, `edge://extensions`, or `brave://extensions`.
3. Turn on **Developer mode** and choose **Load unpacked**.
4. Select the extracted `src/` folder containing `manifest.json`.
5. Open the Fast Approve toolbar button and connect your PAT in Settings.

For official store distribution, install from the respective browser store once that listing is published. This project does not claim a store listing is currently available.

### Safari on macOS

1. Download and extract the [Safari temporary-source ZIP](https://github.com/shubhamcodess/gh-fastapprove/releases/latest/download/fast-approve-safari-temporary-source.zip) into a folder.
2. Enable web developer features in **Safari → Settings → Advanced**.
3. In **Safari → Settings → Developer**, choose **Add Temporary Extension…** and select the extracted folder containing `manifest.json`.
4. Allow GitHub site access if Safari asks.

This is a temporary development install, removed when Safari quits or after 24 hours. A persistent Safari distribution needs a native wrapper app, signing, and its own release process. See [Apple’s Safari extension guide](https://developer.apple.com/documentation/safariservices/running-your-safari-web-extension).

### Firefox

Firefox is not currently supported by the release packages. It needs a separately tested Firefox manifest/background configuration before we should publish a Firefox ZIP.

### Build locally from source

Use the extension source folder [`src/`](src/), containing [`manifest.json`](src/manifest.json). For the same ZIP files CI builds, run `npm run package`; output is written to the ignored `dist/` folder. For temporary local loading without downloading a release, follow the browser-specific steps above using the [`src/`](src/) folder.

## Connect to GitHub

1. In GitHub, [create a fine-grained personal access token](https://github.com/settings/personal-access-tokens/new). Set an expiration, select the appropriate resource owner, and limit access to the repositories you review.
2. Set these repository permissions:

   | Permission | Access | Why |
   | --- | --- | --- |
   | **Actions** | Read-only | Find waiting runs, pending environments, jobs, and steps. |
   | **Deployments** | Read and write | Submit an explicit approval or denial. |

3. In the extension, open **Token settings**. Paste the PAT, choose a strong vault passphrase of at least 12 characters, and select **Verify, encrypt, and save**.
4. Check that the account shown in Settings is the one you expect. Refresh the queue after saving, replacing, or unlocking your token.

Token verification identifies your GitHub account; it does not grant reviewer access. GitHub still enforces required reviewers, self-review restrictions, and other environment protection rules. See the [GitHub deployment review API documentation](https://docs.github.com/en/rest/actions/workflow-runs#review-pending-deployments-for-a-workflow-run).

## Review a deployment

1. **Across repositories:** Click the browser toolbar icon → **Open approval dashboard**. **In one repository:** open its **Actions** page and find **Deployment approvals**.
2. Check the repository, run, and target environment. Use **Open run** to verify details in GitHub if anything looks ambiguous.
3. Choose **Approve** or **Deny**, then select **✓** to submit or **×** to cancel. A submitted approval is not a guarantee that deployment has started or succeeded.

The repository queue checks for updates every 90 seconds while its tab is visible. The cross-repository dashboard reuses a recent scan for up to five minutes and refreshes on demand. Fast Approve limits request concurrency and can retry transient read failures; it does not automatically retry approval or denial requests. If a review times out, check the run in GitHub before attempting it again.

## Security and privacy

- **Token at rest:** Fast Approve stores an AES-256-GCM vault protected by a passphrase-derived key. It does not save the passphrase. While unlocked, the token is available to the extension in browser session storage where supported, otherwise in background memory.
- **Session lock:** An unlock authorizes requests for up to 30 minutes. Lock sooner in Settings. After a lock or token change, stale controls cannot submit decisions for the previous session.
- **Token destination:** Fast Approve sends the PAT directly to `api.github.com`; it does not use your browser’s GitHub login as its API credential.
- **Local activity:** The ledger retains up to 500 local events. It does not store tokens and is not a tamper-proof audit trail.

Read the [Security Policy](SECURITY.md) and [draft Privacy Notice](PRIVACY.md). Removing a saved token from Fast Approve does not revoke it in GitHub.

## Troubleshooting

| If you see… | Try this |
| --- | --- |
| **Locked vault** | Unlock it in **Token settings**, then refresh the queue. If you forgot your passphrase, remove the vault and save a replacement token. |
| **Token accepted, but you can’t review** | Check the token’s repository access, permissions, any required organization approval, and whether GitHub lists your account as an eligible reviewer. |
| **Empty or incomplete queue** | Open the run in GitHub to confirm an environment is waiting. Repositories or runs may be missing when API requests fail, permissions are limited, or a run is outside the current scan’s first 100 waiting runs per repository. |
| **Approval job looks wrong** | The job hint is inferred from reported job status; it is not a verified mapping from GitHub’s approval gate to a specific job. Open the run to confirm. |
| **Rate limit or timeout** | Follow GitHub’s retry time if provided. If you already confirmed a decision, check GitHub before resubmitting. |
| **No tiles on the Actions page** | Check that the extension is enabled and has GitHub site access, then reload the page. The extension targets `github.com`, not self-hosted GitHub Enterprise Server. |
| **Old plaintext token detected** | Use **Clear old plaintext token**, or save a replacement to remove the legacy value. Revoke the old credential on GitHub if no longer needed. |

## Project structure

```text
.github/   CI, releases, and dependency updates
docs/      Product artwork and release guide
src/       Shippable browser-extension source and manifest
scripts/   Package, validation, and release checks
test/      Automated tests
dist/      Generated ZIPs and checksums (ignored by Git)
```

`src/` is the unpacked extension directory for local browser installs. CI packages this directory into browser ZIPs and adds the root MIT license. Generated `dist/` files are intentionally excluded from version control and releases are built from the tagged source.

## Development

**Requirements:** Node.js 20+, npm, and the `zip` / `unzip` command-line utilities for packaging. The runtime uses plain JavaScript, HTML, and CSS.

```bash
npm ci --ignore-scripts
npm run verify
```

If npm is unavailable, run `node scripts/validate-manifest.mjs` and `node --test` from the project root. The test suite uses mocked credentials and does not submit real reviews. The packaging check verifies both ZIP layouts, extension manifests, SHA-256 checksums, and excludes development files. Release publishing also checks that the MIT license, privacy notice, and security-reporting contact have been finalized; see [publication blockers](scripts/validate-release.mjs).

| Area | Files |
| --- | --- |
| Extension entry points | [Manifest](src/manifest.json), [toolbar popup](src/popup.html), [repository injection](src/content.js) |
| Queues and UI | [Toolbar dashboard](src/dashboard.html), [dashboard logic](src/dashboard.js), [repository styles](src/tiles.css) |
| API and authentication | [Background worker](src/background.js), [PAT vault](src/vault.js), [token settings](src/options.html) |
| History | [Activity ledger](src/ledger.html), [ledger logic](src/ledger.js) |
| Verification and release | [Tests](test/), [manifest validation](scripts/validate-manifest.mjs), [package builder](scripts/package.mjs), [package validation](scripts/validate-packages.mjs), [CI workflow](.github/workflows/ci.yml), [release workflow](.github/workflows/release.yml) |

## Project policies

| Document | Where to start |
| --- | --- |
| [Contributing](CONTRIBUTING.md) | Local setup, change review, and bug reports |
| [Code of Conduct](CODE_OF_CONDUCT.md) | Community expectations and reporting |
| [Security Policy](SECURITY.md) | Private vulnerability disclosure and credential handling |
| [Privacy Notice](PRIVACY.md) | What the extension processes and stores (draft) |
| [Changelog](CHANGELOG.md) | Version history |
| [Release guide](docs/RELEASING.md) | Versioning, tagging, and release verification |
| [MIT License](LICENSE.md) | Copyright and license terms |
