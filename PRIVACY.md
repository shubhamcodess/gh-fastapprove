# Fast Approve Privacy Notice

**Effective date:** December 10, 2026
**Publisher:** Shubham Prakash
**Project:** [shubhamcodess/gh-fastapprove](https://github.com/shubhamcodess/gh-fastapprove)

Fast Approve is a browser extension that helps a user review pending GitHub Actions deployment approvals. It is designed to operate directly between the browser and GitHub; it does not use a Fast Approve account, backend, analytics service, or advertising service.

## Information Fast Approve processes

Fast Approve processes information returned by GitHub that is necessary to display or submit a deployment review:

- repository owner, name, and visibility;
- workflow-run, job, step, branch, actor, deployment-environment, and approval-eligibility metadata;
- the user-entered fine-grained GitHub personal access token (PAT), only to authenticate direct requests to GitHub’s API;
- locally generated security and review-event timestamps for the activity ledger.

Fast Approve is not designed to read or store GitHub Actions secrets, workflow logs, repository source code, or the contents of deployment environments.

## Where information goes

The extension sends GitHub API requests directly to `https://api.github.com`. It sends the PAT only as the authorization credential for those GitHub API requests. Fast Approve does not send this information to a Fast Approve server or another third-party service.

## Local storage and retention

| Data | Storage | Retention |
| --- | --- | --- |
| PAT vault | AES-256-GCM encrypted browser extension storage | Until you remove or replace it. |
| Vault passphrase | Not stored | Never persisted by Fast Approve. |
| Unlocked token | Browser session storage where available, otherwise extension background memory | Up to 30 minutes or until you lock/remove it; browser/session lifecycle may end it sooner. |
| Repository and workflow queue data | Extension memory/cache | Typically up to five minutes; cleared when the extension background restarts. |
| Local activity ledger | Browser extension storage | Last 500 local events, until you clear browser extension data or remove the extension. |

Removing the extension or clearing its extension storage removes data stored locally by Fast Approve. Removing a PAT from Fast Approve does not revoke it at GitHub; revoke it from GitHub if it is no longer needed or may be compromised.

## Your choices

You can lock or remove the saved PAT in **Token settings** at any time. You can restrict the token to selected repositories and set an expiration date when creating it in GitHub. You can also remove the extension, clear its browser storage, or revoke the PAT through GitHub.

## Contact

For privacy questions about this open-source project, open an issue in the [project repository](https://github.com/shubhamcodess/gh-fastapprove/issues). Do not include tokens, repository secrets, or private workflow information in an issue. Report security vulnerabilities through the [private vulnerability reporting form](https://github.com/shubhamcodess/gh-fastapprove/security/advisories/new) instead.

## Changes

If this notice changes materially, the update will be committed to this repository and reflected in the release history.
