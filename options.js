const $ = (id) => document.getElementById(id);
const result = $("result");

function show(msg, ok) {
  result.textContent = msg;
  result.className = ok ? "ok" : "err";
}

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

// ---------------- Sign in with GitHub (GitHub App device flow) ----------------
// Runs entirely in this page: no backend, no client secret. Requires the GitHub App
// client ID from src/config.js or managed storage ("github_app_client_id").

async function prtsClientId() {
  const managed = await chrome.storage.managed.get("github_app_client_id").catch(() => ({}));
  return (managed && managed.github_app_client_id) ||
         (typeof PRTS_GITHUB_APP_CLIENT_ID !== "undefined" && PRTS_GITHUB_APP_CLIENT_ID) || "";
}

async function prtsReflectSignedIn() {
  const { token } = await chrome.storage.local.get("token");
  const signedIn = Boolean(token);
  $("signin").textContent = signedIn ? "Sign in again" : "Sign in with GitHub";
  $("signout").style.display = signedIn ? "" : "none";
  if (signedIn) show("Signed in with GitHub.", true);
}

async function prtsInitAuthCards() {
  const managed = await chrome.storage.managed.get("github_token").catch(() => ({}));
  if (managed && managed.github_token) {
    $("managed-banner").style.display = "";
    return; // org token wins; keep the UI minimal
  }
  if (await prtsClientId()) {
    $("app-signin-card").style.display = "";
    await prtsReflectSignedIn();
  }
}
prtsInitAuthCards();

$("signout").addEventListener("click", async () => {
  await chrome.storage.local.remove("token");
  $("device-code").style.display = "none";
  show("Signed out. Anonymous mode: public repos, ~10 min updates.", true);
  await prtsReflectSignedIn();
});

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
  const status = $("signin-status");
  try {
    $("signin").disabled = true;
    const d = await post(`${GH}/login/device/code`, { client_id });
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
        $("device-code").style.display = "none";
        status.textContent = "Signed in!";
        show("Signed in with GitHub.", true);
        await prtsReflectSignedIn();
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
