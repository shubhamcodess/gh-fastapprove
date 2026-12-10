# Contributing to Fast Approve

Thanks for helping improve Fast Approve. Start with the [README](README.md) and follow the [Code of Conduct](CODE_OF_CONDUCT.md).

## Report a bug or suggest a change

For a non-security issue, include the extension version, browser and version, which view you were using, reproduction steps, and what you expected. Use fake repository names and redact private information from screenshots or responses. Never include tokens, vault passphrases, or workflow secrets. Report security issues privately using the [Security Policy](SECURITY.md).

Before implementing a large UI, permission, or authentication change, discuss its scope with the maintainers. The [license status](LICENSE.md) should be resolved before the project starts accepting public contributions.

## Develop and verify locally

1. Use Node.js 20+ and npm. Run `npm ci --ignore-scripts` from the project root.
2. Load the extension using the [local installation guide](README.md#install).
3. Keep changes focused and add regression tests under [`test/`](test/) for new behavior.
4. Run `npm run verify`. The same checks are defined in [CI](.github/workflows/ci.yml).
5. For UI changes, verify both themes, narrow and wide windows, keyboard navigation, and loading, empty, and error states. Test approval decisions only against mocks or throwaway environments with explicit authorization.

Include the problem, approach, and verification steps with a proposed change. If behavior or setup changed, update the [README](README.md) and [changelog](CHANGELOG.md) as appropriate.
