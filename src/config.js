// One-time maintainer setup for "Sign in with GitHub" (device flow).
//
// Preferred: a **GitHub App** (fine-grained, read-only, per-repo installs):
//   1. github.com → Settings → Developer settings → GitHub Apps → New GitHub App
//   2. Webhook: inactive. Repository permissions: Pull requests, Checks,
//      Commit statuses — all Read-only.
//   3. Check "Enable Device Flow"; uncheck "Expire user authorization tokens".
//   4. Paste the Client ID below and leave SCOPE empty.
//
// Admins can override the client ID org-wide via managed storage
// ("oauth_client_id"). No client secret is needed or shipped.
const PRTS_OAUTH_CLIENT_ID = "Iv23li8kwF76VSceQXAi";
const PRTS_OAUTH_SCOPE = "";     // GitHub Apps: permissions live in the app, not a scope
