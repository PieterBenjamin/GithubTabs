import { computeBadge } from "./status.js";

const API = "https://api.github.com";
const ALARM = "poll-prs";
const AUTH_POLL_MS = 60 * 1000;        // with a token
const UNAUTH_POLL_MS = 10 * 60 * 1000; // without a token (60 req/hr budget)

// In-memory ETag cache. Conditional requests answered with 304 don't count
// against the REST rate limit. Best effort: it resets when the worker sleeps.
const etags = new Map(); // url -> { etag, body }

chrome.runtime.onInstalled.addListener(() => chrome.alarms.create(ALARM, { periodInMinutes: 1 }));
chrome.runtime.onStartup.addListener(() => chrome.alarms.create(ALARM, { periodInMinutes: 1 }));

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  const tabId = sender.tab && sender.tab.id;
  if (tabId == null) return;

  if (msg.type === "watch") {
    setWatched(tabId, { ...msg.pr, lastPolled: 0 }).then(() => pollTab(tabId));
  } else if (msg.type === "unwatch") {
    setWatched(tabId, null);
  } else if (msg.type === "refresh") {
    forcePoll(tabId);
  }
  sendResponse && sendResponse({ ok: true });
});

chrome.tabs.onRemoved.addListener((tabId) => setWatched(tabId, null));

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name !== ALARM) return;
  const watched = await getWatched();
  for (const tabId of Object.keys(watched)) pollTab(Number(tabId));
});

async function forcePoll(tabId) {
  const watched = await getWatched();
  const entry = watched[tabId];
  if (!entry) return;
  entry.lastPolled = 0;
  await setWatched(tabId, entry);
  pollTab(tabId);
}

async function getToken() {
  // Org-provisioned token (Chrome managed storage / enterprise policy)
  // takes precedence; fall back to the user's own token (GitHub App sign-in or PAT).
  const managed = await chrome.storage.managed.get("github_token").catch(() => ({}));
  if (managed && managed.github_token) return managed.github_token;
  const { token } = await chrome.storage.local.get("token");
  return token;
}

async function pollTab(tabId) {
  const [watched, token] = await Promise.all([
    getWatched(),
    getToken(),
  ]);
  const entry = watched[tabId];
  if (!entry) return;

  const interval = token ? AUTH_POLL_MS : UNAUTH_POLL_MS;
  if (Date.now() - (entry.lastPolled || 0) < interval - 500) return;

  entry.lastPolled = Date.now();
  await setWatched(tabId, entry);

  try {
    const { owner, repo, number } = entry;
    const base = `${API}/repos/${owner}/${repo}`;
    const pr = await get(`${base}/pulls/${number}`, token);
    if (!pr) throw new Error("no PR payload");

    let reviews = [], checkRuns = null, combinedStatus = null;
    // Merged/closed PRs need no further requests.
    if (!pr.merged && pr.state === "open") {
      const sha = pr.head && pr.head.sha;
      [reviews, checkRuns, combinedStatus] = await Promise.all([
        get(`${base}/pulls/${number}/reviews?per_page=100`, token),
        sha ? get(`${base}/commits/${sha}/check-runs?per_page=100`, token) : null,
        sha ? get(`${base}/commits/${sha}/status`, token) : null,
      ]);
    }

    const badge = computeBadge({ pr, reviews, checkRuns, combinedStatus });
    send(tabId, { type: "status", badge });
  } catch (e) {
    send(tabId, { type: "status", badge: "error", detail: String(e && e.message || e) });
  }
}

async function get(url, token) {
  const headers = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  const cached = etags.get(url);
  if (cached) headers["If-None-Match"] = cached.etag;

  const res = await fetch(url, { headers });
  if (res.status === 304 && cached) return cached.body;
  if (!res.ok) throw new Error(`GitHub API ${res.status} for ${url.replace(API, "")}`);

  const body = await res.json();
  const etag = res.headers.get("etag");
  if (etag) etags.set(url, { etag, body });
  return body;
}

function send(tabId, message) {
  chrome.tabs.sendMessage(tabId, message).catch(() => {
    // Tab navigated away or closed; drop it.
    setWatched(tabId, null);
  });
}

// --- watched-tab registry in session storage (survives worker sleep) ---

async function getWatched() {
  const { watched } = await chrome.storage.session.get("watched");
  return watched || {};
}

async function setWatched(tabId, entry) {
  const watched = await getWatched();
  if (entry) watched[tabId] = entry;
  else delete watched[tabId];
  await chrome.storage.session.set({ watched });
}
