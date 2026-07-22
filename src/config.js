// Auth identity: the Rippling org-owned GitHub App "pull-request-tab-status"
// (github.com/organizations/Rippling/settings/apps/pull-request-tab-status).
// Requirements on the app side: device flow enabled, user-token expiration
// disabled, read-only repo permissions (Pull requests, Checks, Commit
// statuses), and the app installed on the repos to be watched.
//
// Admins can override the client ID org-wide via managed storage
// ("github_app_client_id"). No client secret is needed or shipped.
const PRTS_GITHUB_APP_CLIENT_ID = "Iv23liq8xH79NBL87HH4"; // Rippling org-owned app: pull-request-tab-status
