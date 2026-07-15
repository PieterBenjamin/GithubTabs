// Pure functions: turn GitHub API payloads into a single badge state.
// No browser APIs here so this file is unit-testable in Node.

// Badge states, in priority order (first match wins):
//   merged, closed, changes_requested, ci_failing, ci_pending,
//   approved, ci_passing, draft, none

/**
 * Reduce the review list to the latest actionable state per reviewer.
 * GitHub returns reviews in chronological order. COMMENTED reviews do not
 * change a reviewer's standing; DISMISSED clears it.
 */
export function reviewState(reviews) {
  const latest = new Map(); // login -> APPROVED | CHANGES_REQUESTED
  for (const r of reviews || []) {
    const login = r.user && r.user.login;
    if (!login) continue;
    switch (r.state) {
      case "APPROVED":
      case "CHANGES_REQUESTED":
        latest.set(login, r.state);
        break;
      case "DISMISSED":
        latest.delete(login);
        break;
      default:
        break; // COMMENTED / PENDING: no change
    }
  }
  const states = [...latest.values()];
  if (states.includes("CHANGES_REQUESTED")) return "changes_requested";
  if (states.includes("APPROVED")) return "approved";
  return null;
}

/**
 * Combine modern check runs with the legacy commit-status API.
 * Returns "failing" | "pending" | "passing" | "none".
 */
export function ciState(checkRuns, combinedStatus) {
  const runs = (checkRuns && checkRuns.check_runs) || [];
  const legacyCount = (combinedStatus && combinedStatus.total_count) || 0;
  const legacy = legacyCount > 0 ? combinedStatus.state : null; // success|failure|error|pending

  if (runs.length === 0 && !legacy) return "none";

  const FAIL = new Set(["failure", "timed_out", "cancelled", "action_required", "stale"]);
  let pending = false;
  let failing = false;

  for (const run of runs) {
    if (run.status !== "completed") pending = true;
    else if (FAIL.has(run.conclusion)) failing = true;
    // success / neutral / skipped are fine
  }
  if (legacy === "failure" || legacy === "error") failing = true;
  if (legacy === "pending") pending = true;

  if (failing) return "failing";
  if (pending) return "pending";
  return "passing";
}

/**
 * Fold everything into one badge state.
 * pr: response of GET /repos/{o}/{r}/pulls/{n}
 */
export function computeBadge({ pr, reviews, checkRuns, combinedStatus }) {
  if (!pr) return "none";
  if (pr.merged) return "merged";
  if (pr.state === "closed") return "closed";

  const review = reviewState(reviews);
  if (review === "changes_requested") return "changes_requested";

  const ci = ciState(checkRuns, combinedStatus);
  if (ci === "failing") return "ci_failing";

  // mergeable is null while GitHub computes it in the background; only
  // "dirty" / explicit false signals a real conflict.
  if (pr.mergeable_state === "dirty" || pr.mergeable === false) return "conflict";

  if (ci === "pending") return "ci_pending";

  if (review === "approved") return "approved";
  if (ci === "passing") return "ci_passing";
  if (pr.draft) return "draft";
  return "open"; // open PR, no reviews or checks yet: neutral dot
}

/** Parse /{owner}/{repo}/pull/{number}[/...] from a github.com pathname. */
export function parsePrPath(pathname) {
  const m = /^\/([^/]+)\/([^/]+)\/pull\/(\d+)(?:\/|$)/.exec(pathname);
  if (!m) return null;
  return { owner: m[1], repo: m[2], number: Number(m[3]) };
}
