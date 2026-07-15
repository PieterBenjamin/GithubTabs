import test from "node:test";
import assert from "node:assert/strict";
import { computeBadge, reviewState, ciState, parsePrPath } from "../src/status.js";

const openPr = { state: "open", merged: false, draft: false, head: { sha: "abc" } };
const runs = (...cs) => ({
  check_runs: cs.map((c) =>
    c === "in_progress" || c === "queued"
      ? { status: c, conclusion: null }
      : { status: "completed", conclusion: c }
  ),
});
const review = (login, state) => ({ user: { login }, state });

test("failing check wins over passing checks", () => {
  assert.equal(computeBadge({ pr: openPr, reviews: [], checkRuns: runs("success", "failure", "success") }), "ci_failing");
});

test("in-progress check → pending", () => {
  assert.equal(computeBadge({ pr: openPr, reviews: [], checkRuns: runs("success", "in_progress") }), "ci_pending");
});

test("all green → ci_passing", () => {
  assert.equal(computeBadge({ pr: openPr, reviews: [], checkRuns: runs("success", "skipped", "neutral") }), "ci_passing");
});

test("changes requested beats passing CI", () => {
  assert.equal(
    computeBadge({ pr: openPr, reviews: [review("alice", "CHANGES_REQUESTED")], checkRuns: runs("success") }),
    "changes_requested"
  );
});

test("changes requested beats failing CI (review state is the priority)", () => {
  assert.equal(
    computeBadge({ pr: openPr, reviews: [review("alice", "CHANGES_REQUESTED")], checkRuns: runs("failure") }),
    "changes_requested"
  );
});

test("approval after changes-requested by same reviewer clears it", () => {
  const reviews = [review("alice", "CHANGES_REQUESTED"), review("alice", "APPROVED")];
  assert.equal(computeBadge({ pr: openPr, reviews, checkRuns: runs("success") }), "approved");
});

test("one reviewer approves, another requests changes → changes_requested", () => {
  const reviews = [review("alice", "APPROVED"), review("bob", "CHANGES_REQUESTED")];
  assert.equal(reviewState(reviews), "changes_requested");
});

test("dismissed review clears the reviewer's state", () => {
  const reviews = [review("alice", "CHANGES_REQUESTED"), review("alice", "DISMISSED")];
  assert.equal(reviewState(reviews), null);
});

test("COMMENTED does not overwrite an approval", () => {
  const reviews = [review("alice", "APPROVED"), review("alice", "COMMENTED")];
  assert.equal(reviewState(reviews), "approved");
});

test("approved + passing → approved (double check beats single)", () => {
  assert.equal(
    computeBadge({ pr: openPr, reviews: [review("alice", "APPROVED")], checkRuns: runs("success") }),
    "approved"
  );
});

test("approved but CI still failing → ci_failing", () => {
  assert.equal(
    computeBadge({ pr: openPr, reviews: [review("alice", "APPROVED")], checkRuns: runs("failure") }),
    "ci_failing"
  );
});

test("merged wins over everything", () => {
  const pr = { ...openPr, merged: true, state: "closed" };
  assert.equal(computeBadge({ pr, reviews: [review("a", "CHANGES_REQUESTED")], checkRuns: runs("failure") }), "merged");
});

test("closed unmerged → closed", () => {
  assert.equal(computeBadge({ pr: { ...openPr, state: "closed" } }), "closed");
});

test("legacy commit status: failure counts", () => {
  assert.equal(ciState(null, { state: "failure", total_count: 2 }), "failing");
});

test("legacy commit status with zero statuses is ignored", () => {
  // GitHub returns state:"pending" with total_count:0 when nothing reported.
  assert.equal(ciState(runs("success"), { state: "pending", total_count: 0 }), "passing");
});

test("no checks at all, draft PR → draft", () => {
  assert.equal(computeBadge({ pr: { ...openPr, draft: true }, reviews: [], checkRuns: { check_runs: [] } }), "draft");
});

test("no checks, not draft → open (neutral blue dot)", () => {
  assert.equal(computeBadge({ pr: openPr, reviews: [], checkRuns: { check_runs: [] } }), "open");
});

test("URL parsing", () => {
  assert.deepEqual(parsePrPath("/rails/rails/pull/12345"), { owner: "rails", repo: "rails", number: 12345 });
  assert.deepEqual(parsePrPath("/rails/rails/pull/12345/files"), { owner: "rails", repo: "rails", number: 12345 });
  assert.equal(parsePrPath("/rails/rails/pulls"), null);
  assert.equal(parsePrPath("/rails/rails/issues/12345"), null);
});

test("merge conflict → conflict badge", () => {
  const pr = { state: "open", merged: false, draft: false, mergeable: false, mergeable_state: "dirty" };
  assert.equal(computeBadge({ pr, reviews: [], checkRuns: { check_runs: [] } }), "conflict");
});

test("conflict loses to failing CI and changes requested", () => {
  const pr = { state: "open", merged: false, draft: false, mergeable_state: "dirty" };
  const failing = { check_runs: [{ status: "completed", conclusion: "failure" }] };
  assert.equal(computeBadge({ pr, reviews: [], checkRuns: failing }), "ci_failing");
  const cr = [{ user: { login: "a" }, state: "CHANGES_REQUESTED", submitted_at: "2026-01-01T00:00:00Z" }];
  assert.equal(computeBadge({ pr, reviews: cr, checkRuns: { check_runs: [] } }), "changes_requested");
});

test("mergeable null (still computing) is not a conflict", () => {
  const pr = { state: "open", merged: false, draft: false, mergeable: null, mergeable_state: "unknown" };
  assert.equal(computeBadge({ pr, reviews: [], checkRuns: { check_runs: [] } }), "open");
});

test("conflict beats pending CI", () => {
  const pr = { state: "open", merged: false, draft: false, mergeable_state: "dirty" };
  const pending = { check_runs: [{ status: "in_progress", conclusion: null }] };
  assert.equal(computeBadge({ pr, reviews: [], checkRuns: pending }), "conflict");
});
