# Privacy Policy — PR Tab Status

_Last updated: July 15, 2026_

PR Tab Status is a Chrome extension that displays the review/CI status of
GitHub pull requests in the tab favicon.

## Data collection

**We collect nothing.** The extension has no analytics, no telemetry, no
remote servers of its own, and no accounts.

## What the extension stores, and where

- **GitHub access token (optional).** If you sign in with GitHub, the token
  issued by the device-flow authorization is stored locally via
  `chrome.storage.local` on your device and sent only to `api.github.com` to
  authenticate API requests. It never leaves your machine otherwise.
- **Per-tab PR state** (which tabs show which PR, last known status, ETags).
  Stored in `chrome.storage.session`; discarded when the browser closes.

## Network requests

The extension talks to exactly one external service: the GitHub REST API
(`api.github.com`), to read pull request, review, and check status for PRs
you have open in a tab. It runs only on `github.com` pages.

## Data sharing and sale

No data is shared with or sold to anyone. There are no third parties.

## Permissions justification

- `storage` — save your token and per-tab state locally
- `alarms` — schedule background polling
- `host_permissions: github.com, api.github.com` — read PR pages and query
  the GitHub API

## Contact

Open an issue at https://github.com/PieterBenjamin/GithubTabs/issues
