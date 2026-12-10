# Security Policy

## Reporting a vulnerability

Do not file public issues for security vulnerabilities. Contact the maintainers through the support channel listed in the published store listing. Include reproduction steps, affected browser/version, and impact. Never include access tokens, repository secrets, or private workflow logs.

## Credential model

PAT mode stores an AES-GCM encrypted vault in extension-local storage. Its passphrase is never persisted. The token is kept only in browser session storage after unlock. GitHub App mode is intended for a production Gateboard service that issues short-lived credentials; do not place a GitHub App private key in this extension.
