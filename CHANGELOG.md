# Changelog

## Unreleased
- Finalize the public privacy notice and GitHub private vulnerability reporting channel.
- Add the MIT License for public use of Fast Approve.
- Add CI browser-package artifacts and a tag-triggered release workflow with stable latest-release downloads and SHA-256 checksums.
- Add Chromium and Safari temporary-source distribution bundles.
- Renamed the product to **Fast Approve** across the extension and documentation.

## 1.2.1 — PAT-only authentication
- Removed unused service configuration.
- Verify account identity before saving or unlocking; add timed locks and explicit legacy token cleanup.
- Bind review actions and queue caches to the originating unlocked session.

## 1.2.0 — Security foundation
- Added encrypted PAT vault with session-only unlock state.
- Added local token-free activity ledger.
- Added baseline Node tests, manifest validation, CI, security policy, privacy-policy draft, and release documentation.
