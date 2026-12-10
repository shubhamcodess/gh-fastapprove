# Release process

Fast Approve builds downloadable bundles from a versioned Git tag. Do not push a release tag until the project’s publication-readiness gate passes.

## Before tagging

1. Confirm the public repository is `shubhamcodess/gh-fastapprove` (or update all release links in `README.md` if its canonical path changes).
2. The project is licensed under MIT. Confirm `PRIVACY.md` and `SECURITY.md` remain accurate for the release; the release workflow deliberately fails when either policy contains unresolved placeholder text.
3. Bump the same semantic version in `src/manifest.json`, `package.json`, and `package-lock.json`.
4. Update `CHANGELOG.md`, run `npm ci --ignore-scripts`, `npm run verify`, `npm run package`, `npm run validate:packages`, and `npm run validate:release`.
5. Commit and push the release-ready changes to `main`.

## Publish

Create a tag that exactly matches the manifest version, for example:

```bash
VERSION="$(node -p 'require("./src/manifest.json").version')"
git tag -a "v$VERSION" -m "Fast Approve v$VERSION"
git push origin "v$VERSION"
```

Pushing `v*` runs `.github/workflows/release.yml`. It checks out the tagged source, runs tests, validates the tag/version, packages both supported targets, verifies the ZIPs and SHA-256 list, then creates a GitHub Release with generated notes and attaches:

- `fast-approve-chromium.zip`
- `fast-approve-safari-temporary-source.zip`
- `SHA256SUMS.txt`
- `release-manifest.json`

The workflow uses the repository-provided token with `contents: write`; no personal release token or external release action is needed. The CI workflow separately uploads test-build artifacts for 30 days for pull requests and main-branch runs.

## After publish

Verify the release page and asset checksums. The README’s `releases/latest/download/<asset-name>` URLs resolve to the latest release, so asset names must remain stable across versions. GitHub documents this URL pattern in [Linking to releases](https://docs.github.com/en/repositories/releasing-projects-on-github/linking-to-releases).

## Supported release packages

- **Chromium ZIP:** production extension bundle suitable for local loading and browser-store submission after each store’s review.
- **Safari temporary-source ZIP:** development source for Safari’s temporary extension workflow. It is not a signed macOS app, notarized installer, or Safari App Store distribution.
- **Firefox:** not packaged until a dedicated Firefox manifest/background build passes browser testing.
