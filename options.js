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
  ["conflict", "Merge conflicts"],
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

// ---------------- Sign in with GitHub (OAuth device flow) ----------------
// Runs entirely in this page: no backend, no client secret. Requires a
// client ID from src/config.js or managed storage ("oauth_client_id").

async function prtsClientId() {
  const managed = await chrome.storage.managed.get("oauth_client_id").catch(() => ({}));
  return (managed && managed.oauth_client_id) ||
         (typeof PRTS_OAUTH_CLIENT_ID !== "undefined" && PRTS_OAUTH_CLIENT_ID) || "";
}

async function prtsInitAuthCards() {
  const managed = await chrome.storage.managed.get("github_token").catch(() => ({}));
  if (managed && managed.github_token) {
    $("managed-banner").style.display = "";
    return; // org token wins; keep the UI minimal
  }
  if (await prtsClientId()) $("oauth-card").style.display = "";
}
prtsInitAuthCards();

const GH = "https://github.com";
const form = (o) => Object.entries(o).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&");
const post = async (url, body) => {
  const res = await fetch(url, {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
    body: form(body),
  });
  if (!res.ok) throw new Error(`GitHub said ${res.status}`);
  return res.json();
};

$("signin").addEventListener("click", async () => {
  const client_id = await prtsClientId();
  const status = $("oauth-status");
  try {
    $("signin").disabled = true;
    const scope = (typeof PRTS_OAUTH_SCOPE !== "undefined" && PRTS_OAUTH_SCOPE) || "";
    const body = scope ? { client_id, scope } : { client_id };
    const d = await post(`${GH}/login/device/code`, body);
    $("user-code").textContent = d.user_code;
    const link = $("verify-link");
    link.href = d.verification_uri;
    link.textContent = d.verification_uri;
    $("device-code").style.display = "";
    window.open(d.verification_uri, "_blank");

    let interval = (d.interval || 5) * 1000;
    const deadline = Date.now() + (d.expires_in || 900) * 1000;
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, interval));
      const t = await post(`${GH}/login/oauth/access_token`, {
        client_id,
        device_code: d.device_code,
        grant_type: "urn:ietf:params:oauth:grant-type:device_code",
      });
      if (t.access_token) {
        await chrome.storage.local.set({ token: t.access_token });
        $("token").value = t.access_token;
        status.textContent = "Signed in! Token saved.";
        show("Signed in with GitHub — token saved.", true);
        return;
      }
      if (t.error === "slow_down") interval += 5000;
      else if (t.error === "expired_token") { status.textContent = "Code expired — click Sign in again."; break; }
      else if (t.error === "access_denied") { status.textContent = "Authorization was denied."; break; }
      else if (t.error && t.error !== "authorization_pending") {
        status.textContent = `GitHub error: ${t.error}`; break;
      }
    }
  } catch (e) {
    status.textContent = `Error: ${e.message}`;
  } finally {
    $("signin").disabled = false;
  }
});
