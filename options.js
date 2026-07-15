const $ = (id) => document.getElementById(id);
const result = $("result");

function show(msg, ok) {
  result.textContent = msg;
  result.className = ok ? "ok" : "err";
}

chrome.storage.local.get("token").then(({ token }) => {
  if (token) $("token").value = token;
});

$("save").addEventListener("click", async () => {
  const token = $("token").value.trim();
  await chrome.storage.local.set({ token });
  show(token ? "Saved." : "Saved (empty — anonymous mode).", true);
});

$("clear").addEventListener("click", async () => {
  $("token").value = "";
  await chrome.storage.local.remove("token");
  show("Token cleared. Anonymous mode: public repos, ~10 min updates.", true);
});

$("test").addEventListener("click", async () => {
  const token = $("token").value.trim();
  if (!token) { show("Enter a token first.", false); return; }
  show("Testing…", true);
  try {
    const res = await fetch("https://api.github.com/user", {
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${token}`,
        "X-GitHub-Api-Version": "2022-11-28",
      },
    });
    if (!res.ok) { show(`GitHub said ${res.status} ${res.statusText}. Check the token.`, false); return; }
    const user = await res.json();
    const remaining = res.headers.get("x-ratelimit-remaining");
    const limit = res.headers.get("x-ratelimit-limit");
    show(`Token works — authenticated as ${user.login} (rate limit ${remaining}/${limit}). Remember to click Save.`, true);
  } catch (e) {
    show(`Network error: ${e.message}`, false);
  }
});

// Legend rendered with the same code the favicon uses.
const LEGEND = [
  ["ci_passing", "Checks passing"],
  ["approved", "Approved (and checks passing)"],
  ["ci_failing", "Checks failing"],
  ["changes_requested", "Changes requested"],
  ["ci_pending", "Checks running"],
  ["merged", "Merged"],
  ["open", "Open, no reviews or checks yet"],
  ["closed", "Closed without merging"],
  ["draft", "Draft, no checks"],
  ["error", "Status unavailable (rate limit / no access)"],
];
const legend = $("legend");
for (const [badge, label] of LEGEND) {
  const img = document.createElement("img");
  img.src = prtsDrawFavicon(badge, document);
  img.alt = badge;
  const span = document.createElement("span");
  span.textContent = label;
  legend.append(img, span);
}
