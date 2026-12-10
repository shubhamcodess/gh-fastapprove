# Security Policy

## Reporting a vulnerability

Do **not** open a public issue for a security vulnerability. Use GitHub’s [private vulnerability reporting form](https://github.com/shubhamcodess/gh-fastapprove/security/advisories/new) for this repository.

Include the affected Fast Approve version, browser and operating system, a safe reproduction path, and the security impact. Never include a PAT, vault passphrase, repository secret, or private workflow log. Maintainers will acknowledge reports through GitHub’s private advisory flow and coordinate a fix before public disclosure where practical.

## Credential model

Fast Approve uses fine-grained PATs directly with GitHub. The vault uses AES-256-GCM and a passphrase-derived PBKDF2 key. The passphrase is not persisted. While unlocked, the plaintext token is held in extension session storage where available, otherwise in background memory. Requests require an unexpired unlock (30 minutes maximum); expired session data is discarded on next access. This protects the token at rest, not against a compromised browser or device while unlocked.

Use a fine-grained, time-limited PAT with access only to the repositories you review. Remove the vault locally and revoke the token on GitHub if it is compromised.

## Supported versions

Security fixes are made against the latest published release and the `main` branch. Older releases may receive a fix only when the issue is severe and a safe patch is practical.
