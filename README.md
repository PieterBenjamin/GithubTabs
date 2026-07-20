# PR Tab Status

Chrome extension (Manifest V3) that shows the status of a GitHub pull request
in the tab favicon: checks passing/failing/running, changes requested,
approved, merged, closed.

## How it works

- A content script on `github.com` detects PR pages (including Turbo/SPA
  navigation) and registers the tab with the background service worker.
- The service worker polls the GitHub REST API (`pulls`, `reviews`,
  `check-runs`, legacy `status`) on a `chrome.alarms` schedule — every minute
  with a token, every ~10 minutes anonymously — using ETag conditional
  requests so unchanged responses don't consume rate limit.
- The computed badge is sent back to the tab, which draws a 32px canvas
  favicon and pins it against GitHub's own dynamic favicon updates with a
  MutationObserver on `<head>`.

Badge priority: merged > closed > changes requested > checks failing > merge conflicts >
checks running > approved > checks passing > draft > open (neutral blue dot).

## Install (unpacked, for development)

1. `chrome://extensions` → enable **Developer mode**.
2. **Load unpacked** → select this folder.
3. Optional but recommended: click **Details → Extension options** and
   **Sign in with GitHub** (device flow) to poll every minute and see private
   repos. Requires the GitHub App client ID configured in `src/config.js`
   (see [Team rollout](#team-rollout-one-click-installs)).

## Manual validation matrix

| # | Scenario | Steps | Expected favicon |
|---|----------|-------|------------------|
| 1 | Failing CI | Open a PR with a red X in the checks box | Red circle, white X |
| 2 | Passing CI | Open a PR with all checks green | Green circle, check |
| 3 | Changes requested | Open a PR where a reviewer requested changes | Orange circle, ± |
| 4 | Changes requested + failing CI | Both at once | Orange (review outranks CI) |
| 5 | Approved | Approved review, checks green | Green circle, double check |
| 6 | Running checks | Push a commit, look while CI runs | Yellow circle, dot |
| 7 | Merged | Open an already-merged PR | Purple circle, merge glyph |
| 8 | Closed | Open a closed-unmerged PR | Gray circle, X |
| 8a | Merge conflict | Open a PR with conflicting changes | Dark red circle, ! |
| 8b | Open, no signal | Open a PR with no reviews and no CI | Blue circle, dot |
| 9 | Live transition | Keep a PR tab in the background while CI finishes | Icon flips within ~1 min (signed in) without touching the tab |
| 10 | SPA navigation | From a PR, click to another PR via the repo's PR list (no full reload) | Icon updates to the new PR; leaves PR page → GitHub's own favicon returns |
| 11 | Favicon fight | On a PR page, wait for GitHub's native favicon update | Ours stays (MutationObserver re-asserts) |
| 12 | Signed out, private repo | Sign out, open private PR | Gray "?" (status unavailable) |
| 13 | Revoked token | Sign in, then revoke the app's authorization on GitHub | Gray "?" (status unavailable) |
| 14a | Many tabs | 20+ PR tabs open for an hour | No rate-limit errors (check service worker console) |

Good public PRs for cases 1–8: any busy repo's PR list filtered by
`is:pr is:open status:failure`, `status:success`, `review:changes-requested`,
`review:approved` (GitHub search qualifiers).

## Debugging

- Service worker logs: `chrome://extensions` → PR Tab Status → **service
  worker** link.
- Content script logs: DevTools on the PR tab.
- `preview.html`: open directly in a browser to see every badge rendered by
  the real favicon code.

## Packaging for the Chrome Web Store

Zip the folder contents (manifest at the ZIP root), upload via the Developer
Dashboard. This extension needs no remote code and only `storage`, `alarms`,
and `github.com`/`api.github.com` host permissions. The token is stored in
`chrome.storage.local` and sent only to `api.github.com` — say exactly that
in the privacy disclosures.

## Reference documentation

Chrome extension platform (Google):

- [Extensions overview / get started](https://developer.chrome.com/docs/extensions/get-started)
- [Load an unpacked extension](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world#load-unpacked)
- [Manifest V3 reference](https://developer.chrome.com/docs/extensions/reference/manifest)
- [Extension service workers](https://developer.chrome.com/docs/extensions/develop/concepts/service-workers)
- [`chrome.storage` API](https://developer.chrome.com/docs/extensions/reference/api/storage)
- [`chrome.alarms` API](https://developer.chrome.com/docs/extensions/reference/api/alarms)
- [Register as a Chrome Web Store developer](https://developer.chrome.com/docs/webstore/register)
- [Publish to the Chrome Web Store](https://developer.chrome.com/docs/webstore/publish)

GitHub REST API (used by the background poller):

- [Pull requests](https://docs.github.com/en/rest/pulls/pulls)
- [Pull request reviews](https://docs.github.com/en/rest/pulls/reviews)
- [Check runs](https://docs.github.com/en/rest/checks/runs)
- [Commit statuses (legacy)](https://docs.github.com/en/rest/commits/statuses)
- [Rate limits & conditional requests (ETag)](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api)

## License

[MIT](./LICENSE)

## Regenerating preview.html

`preview.html` embeds a copy of `src/favicon.js` so it can be opened as a
standalone file. After editing `favicon.js`, re-inline it:

```bash
python3 - << 'PY'
import re
html = open("preview.html").read()
favicon = open("src/favicon.js").read()
html = re.sub(r"<script>\n/\* Inlined from src/favicon\.js.*?</script>",
              "<script>\n/* Inlined from src/favicon.js so this file works standalone.\n"
              "   Regenerate after editing favicon.js (see README). */\n" + favicon + "\n</script>",
              html, flags=re.S)
open("preview.html", "w").write(html)
PY
```

## Team rollout (one-click installs)

Auth resolution order: **managed policy token → user's own token (GitHub
sign-in) → anonymous**.

### Option A — per-user "Sign in with GitHub" (recommended)

One-time maintainer setup:
1. github.com → Settings → Developer settings → **GitHub Apps → New GitHub App** — read-only permissions (Pull requests, Checks, Commit statuses), webhook inactive
   (homepage/callback URL values don't matter for device flow).
2. In the app settings, check **Enable Device Flow**.
3. Paste the Client ID into `src/config.js` and republish.

Each teammate's one-time setup: extension options → **Sign in with GitHub**
→ enter the 8-character code GitHub shows → done. No PATs, no copy-paste,
no client secret anywhere.

### Option B — zero user action via managed storage

IT provisions one long-lived **read-only** token (fine-grained: Pull
requests + Checks + Commit statuses on the relevant repos) and pushes it by
policy. In Google Admin console: Devices → Chrome → Apps & extensions →
select this extension → **Policy for extensions**:

```json
{
  "github_token": { "Value": "github_pat_XXXX" },
  "github_app_client_id": { "Value": "Iv23XXXX" }
}
```

Every install picks it up silently; the options page shows a "Managed by
your organization" banner. Trade-offs to clear with security first: the
token is shared (one API identity for the whole team) and readable by any
user of the extension via DevTools. Keep it read-only and narrowly scoped.

Options A and B compose: push only `github_app_client_id` via policy to keep
per-user identity with zero maintainer republish.
