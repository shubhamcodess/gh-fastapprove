# Security Policy

## Reporting a vulnerability

Do not file public issues for security vulnerabilities. Contact a project maintainer privately. A public disclosure address has not yet been set up; it should be added here before store publication. Include reproduction steps, affected browser/version, and impact. Never include access tokens, repository secrets, or private workflow logs.

## Credential model

Fast Approve uses fine-grained PATs directly with GitHub. The vault uses AES-256-GCM and a passphrase-derived PBKDF2 key. The passphrase is not persisted. While unlocked, the plaintext token is held in extension session storage where available, otherwise in background memory. Requests require an unexpired unlock (30 minutes maximum); expired session data is discarded on next access. This protects the token at rest, not against a compromised browser or device while unlocked. Remove the vault locally and revoke the token on GitHub if it is compromised.
