const encoder = new TextEncoder();
const decoder = new TextDecoder();
const FRONTEND_FALLBACK = "https://tromeoprince.github.io/random2/";

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const nowSeconds = () => Math.floor(Date.now() / 1000);
function base64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
function decodeBase64Url(value) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, character => character.charCodeAt(0));
}
function randomToken() {
  return base64Url(crypto.getRandomValues(new Uint8Array(32)));
}
async function sha256(value) {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(value));
  return base64Url(new Uint8Array(digest));
}
function corsHeaders(request, env) {
  const origin = request.headers.get("Origin") || "";
  const allowed = (env.ALLOWED_ORIGINS || "").split(",").map(value => value.trim()).filter(Boolean);
  const headers = {
    "Vary": "Origin",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Max-Age": "86400"
  };
  if (origin && allowed.includes(origin)) headers["Access-Control-Allow-Origin"] = origin;
  return headers;
}
function json(request, env, data, status = 200) {
  const headers = new Headers(corsHeaders(request, env));
  headers.set("Content-Type", "application/json; charset=utf-8");
  headers.set("Cache-Control", "no-store");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "no-referrer");
  return new Response(JSON.stringify(data), { status, headers });
}
function frontendRedirect(env, values = {}, clearOAuthCookie = false) {
  const target = new URL(env.FRONTEND_URL || FRONTEND_FALLBACK);
  target.search = "";
  for (const [key, value] of Object.entries(values)) target.searchParams.set(key, String(value));
  target.hash = "/connect";
  const headers = new Headers({ "Location": target.toString(), "Cache-Control": "no-store" });
  if (clearOAuthCookie) headers.append("Set-Cookie", "__Host-echo_oauth_state=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax");
  return new Response(null, { status: 302, headers });
}
function isConfigured(env) {
  return Boolean(env.GITHUB_APP_CLIENT_ID && env.GITHUB_APP_CLIENT_SECRET && env.TOKEN_ENCRYPTION_KEY && env.DB);
}
async function encryptionKey(env) {
  if (!env.TOKEN_ENCRYPTION_KEY) throw new Error("Token encryption is not configured.");
  const raw = decodeBase64Url(env.TOKEN_ENCRYPTION_KEY);
  if (raw.length !== 32) throw new Error("Token encryption key must be 32 bytes.");
  return crypto.subtle.importKey("raw", raw, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}
async function encryptToken(value, env) {
  const key = await encryptionKey(env);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, encoder.encode(value));
  return base64Url(iv) + "." + base64Url(new Uint8Array(encrypted));
}
async function decryptToken(value, env) {
  const [ivText, cipherText] = String(value || "").split(".");
  if (!ivText || !cipherText) throw new Error("Stored token is unreadable.");
  const key = await encryptionKey(env);
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: decodeBase64Url(ivText) }, key, decodeBase64Url(cipherText));
  return decoder.decode(plain);
}
async function githubRequest(path, token) {
  const response = await fetch("https://api.github.com" + path, {
    headers: {
      "Authorization": "Bearer " + token,
      "Accept": "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "Echo-Connect"
    }
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401) throw new HttpError(401, "GitHub authorization expired. Reconnect your GitHub account.");
    if (response.status === 403) throw new HttpError(403, payload.message || "GitHub denied this request. Check the app's repository permissions.");
    if (response.status === 404) throw new HttpError(404, "That repository or installation is not available to this account.");
    throw new HttpError(response.status, payload.message || "GitHub could not complete the request.");
  }
  return payload;
}
async function accessTokenFor(userId, env) {
  const row = await env.DB.prepare("SELECT access_token_ciphertext, refresh_token_ciphertext, access_expires_at, refresh_expires_at FROM github_connections WHERE user_id = ?").bind(userId).first();
  if (!row) throw new HttpError(401, "Connect GitHub again to continue.");
  const now = nowSeconds();
  if (row.access_expires_at > now + 90) return decryptToken(row.access_token_ciphertext, env);
  if (!row.refresh_token_ciphertext || row.refresh_expires_at <= now) {
    throw new HttpError(401, "Your GitHub connection needs to be renewed. Connect GitHub again.");
  }
  const oldRefreshCipher = row.refresh_token_ciphertext;
  const refreshToken = await decryptToken(oldRefreshCipher, env);
  const params = new URLSearchParams({
    client_id: env.GITHUB_APP_CLIENT_ID,
    client_secret: env.GITHUB_APP_CLIENT_SECRET,
    grant_type: "refresh_token",
    refresh_token: refreshToken
  });
  const response = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: { "Accept": "application/json", "Content-Type": "application/x-www-form-urlencoded" },
    body: params.toString()
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.access_token) throw new HttpError(401, "GitHub could not renew this connection. Reconnect your account.");
  const accessCipher = await encryptToken(payload.access_token, env);
  const refreshCipher = payload.refresh_token ? await encryptToken(payload.refresh_token, env) : oldRefreshCipher;
  const accessExpiry = now + Number(payload.expires_in || 28800);
  const refreshExpiry = payload.refresh_token_expires_in ? now + Number(payload.refresh_token_expires_in) : row.refresh_expires_at;
  const updated = await env.DB.prepare(
    "UPDATE github_connections SET access_token_ciphertext = ?, refresh_token_ciphertext = ?, access_expires_at = ?, refresh_expires_at = ?, updated_at = ? WHERE user_id = ? AND refresh_token_ciphertext = ?"
  ).bind(accessCipher, refreshCipher, accessExpiry, refreshExpiry, now, userId, oldRefreshCipher).run();
  if (updated.meta && updated.meta.changes === 0) {
    const latest = await env.DB.prepare("SELECT access_token_ciphertext, access_expires_at FROM github_connections WHERE user_id = ?").bind(userId).first();
    if (latest && latest.access_expires_at > now) return decryptToken(latest.access_token_ciphertext, env);
  }
  return payload.access_token;
}
async function requireUser(request, env) {
  const header = request.headers.get("Authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token) throw new HttpError(401, "Sign in with GitHub to continue.");
  const tokenHash = await sha256(token);
  const now = nowSeconds();
  const row = await env.DB.prepare(
    "SELECT s.user_id, s.last_used_at, u.github_login, u.display_name, u.avatar_url FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?"
  ).bind(tokenHash, now).first();
  if (!row) throw new HttpError(401, "Your Echo session has expired. Sign in again.");
  if (row.last_used_at < now - 300) {
    await env.DB.prepare("UPDATE sessions SET last_used_at = ? WHERE token_hash = ?").bind(now, tokenHash).run();
  }
  return row;
}
async function handleGithubStart(request, env) {
  if (!isConfigured(env)) return frontendRedirect(env, { echo_error: "GitHub sign-in is not configured yet." });
  const state = randomToken();
  const now = nowSeconds();
  await env.DB.prepare("DELETE FROM oauth_states WHERE expires_at < ?").bind(now).run();
  await env.DB.prepare("INSERT INTO oauth_states (state_hash, created_at, expires_at) VALUES (?, ?, ?)").bind(await sha256(state), now, now + 600).run();
  const callback = env.GITHUB_REDIRECT_URI || new URL("/auth/github/callback", request.url).toString();
  const target = new URL("https://github.com/login/oauth/authorize");
  target.searchParams.set("client_id", env.GITHUB_APP_CLIENT_ID);
  target.searchParams.set("redirect_uri", callback);
  target.searchParams.set("state", state);
  target.searchParams.set("allow_signup", "true");
  const headers = new Headers({ "Location": target.toString(), "Cache-Control": "no-store" });
  headers.append("Set-Cookie", "__Host-echo_oauth_state=" + encodeURIComponent(state) + "; Path=/; Max-Age=600; HttpOnly; Secure; SameSite=Lax");
  return new Response(null, { status: 302, headers });
}
async function handleGithubCallback(request, env) {
  const url = new URL(request.url);
  if (url.searchParams.has("error")) return frontendRedirect(env, { echo_error: "GitHub authorization was cancelled." }, true);
  const code = url.searchParams.get("code") || "";
  const state = url.searchParams.get("state") || "";
  if (!code || !state) return frontendRedirect(env, { echo_error: "GitHub did not return a valid authorization response." }, true);
  const cookieHeader = request.headers.get("Cookie") || "";
  const cookiePart = cookieHeader.split(";").map(part => part.trim()).find(part => part.startsWith("__Host-echo_oauth_state=")) || "";
  let cookieState = "";
  try { cookieState = decodeURIComponent(cookiePart.slice("__Host-echo_oauth_state=".length)); } catch {}
  if (!cookieState || cookieState !== state) return frontendRedirect(env, { echo_error: "The sign-in request could not be verified. Please start again." }, true);
  const now = nowSeconds();
  const stateHash = await sha256(state);
  const savedState = await env.DB.prepare("SELECT state_hash FROM oauth_states WHERE state_hash = ? AND expires_at > ?").bind(stateHash, now).first();
  if (!savedState) return frontendRedirect(env, { echo_error: "The sign-in request expired. Please try again." }, true);
  await env.DB.prepare("DELETE FROM oauth_states WHERE state_hash = ?").bind(stateHash).run();
  try {
    const callback = env.GITHUB_REDIRECT_URI || new URL("/auth/github/callback", request.url).toString();
    const params = new URLSearchParams({
      client_id: env.GITHUB_APP_CLIENT_ID,
      client_secret: env.GITHUB_APP_CLIENT_SECRET,
      code,
      redirect_uri: callback
    });
    const tokenResponse = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: { "Accept": "application/json", "Content-Type": "application/x-www-form-urlencoded" },
      body: params.toString()
    });
    const tokens = await tokenResponse.json().catch(() => ({}));
    if (!tokenResponse.ok || !tokens.access_token) return frontendRedirect(env, { echo_error: "GitHub could not complete authorization. Check the GitHub App configuration." }, true);
    const profile = await githubRequest("/user", tokens.access_token);
    const userId = String(profile.id);
    const accessCipher = await encryptToken(tokens.access_token, env);
    const refreshCipher = tokens.refresh_token ? await encryptToken(tokens.refresh_token, env) : "";
    const accessExpiry = now + Number(tokens.expires_in || 28800);
    const refreshExpiry = tokens.refresh_token_expires_in ? now + Number(tokens.refresh_token_expires_in) : 0;
    await env.DB.prepare(
      "INSERT INTO users (id, github_login, display_name, avatar_url, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET github_login = excluded.github_login, display_name = excluded.display_name, avatar_url = excluded.avatar_url, updated_at = excluded.updated_at"
    ).bind(userId, profile.login || "", profile.name || profile.login || "", profile.avatar_url || "", now, now).run();
    await env.DB.prepare(
      "INSERT INTO github_connections (user_id, access_token_ciphertext, refresh_token_ciphertext, access_expires_at, refresh_expires_at, connected_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET access_token_ciphertext = excluded.access_token_ciphertext, refresh_token_ciphertext = excluded.refresh_token_ciphertext, access_expires_at = excluded.access_expires_at, refresh_expires_at = excluded.refresh_expires_at, connected_at = excluded.connected_at, updated_at = excluded.updated_at"
    ).bind(userId, accessCipher, refreshCipher, accessExpiry, refreshExpiry, now, now).run();
    const loginCode = randomToken();
    await env.DB.prepare("DELETE FROM login_codes WHERE expires_at < ?").bind(now).run();
    await env.DB.prepare("INSERT INTO login_codes (code_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)").bind(await sha256(loginCode), userId, now, now + 90).run();
    return frontendRedirect(env, { echo_login: loginCode }, true);
  } catch (error) {
    return frontendRedirect(env, { echo_error: error instanceof HttpError ? error.message : "GitHub sign-in could not be completed." }, true);
  }
}
async function handleExchange(request, env) {
  let body;
  try { body = await request.json(); } catch { throw new HttpError(400, "A valid sign-in code is required."); }
  const code = typeof body.code === "string" ? body.code : "";
  if (code.length < 30 || code.length > 160) throw new HttpError(400, "The sign-in code is invalid.");
  const now = nowSeconds();
  const codeHash = await sha256(code);
  const record = await env.DB.prepare("SELECT user_id FROM login_codes WHERE code_hash = ? AND expires_at > ?").bind(codeHash, now).first();
  if (!record) throw new HttpError(401, "The sign-in link expired. Start again.");
  await env.DB.prepare("DELETE FROM login_codes WHERE code_hash = ?").bind(codeHash).run();
  const sessionToken = randomToken();
  const expiresAt = now + 43200;
  await env.DB.prepare("INSERT INTO sessions (token_hash, user_id, created_at, expires_at, last_used_at) VALUES (?, ?, ?, ?, ?)").bind(await sha256(sessionToken), record.user_id, now, expiresAt, now).run();
  const user = await env.DB.prepare("SELECT id, github_login, display_name, avatar_url FROM users WHERE id = ?").bind(record.user_id).first();
  return json(request, env, { sessionToken, expiresAt, user: { id: user.id, login: user.github_login, name: user.display_name, avatarUrl: user.avatar_url } });
}
async function handleAuthMe(request, env) {
  const user = await requireUser(request, env);
  return json(request, env, { user: { id: user.user_id, login: user.github_login, name: user.display_name, avatarUrl: user.avatar_url }, githubConnected: true });
}
async function handleLogout(request, env) {
  const header = request.headers.get("Authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (token) {
    const tokenHash = await sha256(token);
    const session = await env.DB.prepare("SELECT user_id FROM sessions WHERE token_hash = ?").bind(tokenHash).first();
    if (session) {
      await env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(session.user_id).run();
      await env.DB.prepare("DELETE FROM github_connections WHERE user_id = ?").bind(session.user_id).run();
    }
  }
  return json(request, env, { ok: true });
}
async function handleInstallations(request, env) {
  const user = await requireUser(request, env);
  const token = await accessTokenFor(user.user_id, env);
  const result = await githubRequest("/user/installations?per_page=100", token);
  const installations = (result.installations || []).map(item => ({
    id: item.id,
    account: item.account?.login || "GitHub account",
    accountType: item.account?.type || "",
    avatarUrl: item.account?.avatar_url || "",
    repositorySelection: item.repository_selection || "selected",
    appId: item.app_id || null
  }));
  return json(request, env, { installations });
}
async function handleRepositories(request, env, url) {
  const user = await requireUser(request, env);
  const installationId = url.searchParams.get("installation_id") || "";
  if (!/^\d{1,20}$/.test(installationId)) throw new HttpError(400, "Choose a valid GitHub installation.");
  const token = await accessTokenFor(user.user_id, env);
  const installations = await githubRequest("/user/installations?per_page=100", token);
  const allowed = (installations.installations || []).some(item => String(item.id) === installationId);
  if (!allowed) throw new HttpError(403, "That GitHub installation does not belong to this signed-in account.");
  const page = Math.max(1, Math.min(100, Number.parseInt(url.searchParams.get("page") || "1", 10) || 1));
  const result = await githubRequest("/user/installations/" + installationId + "/repositories?per_page=100&page=" + page, token);
  const repositories = (result.repositories || []).map(repo => ({
    id: repo.id,
    name: repo.name,
    fullName: repo.full_name,
    owner: repo.owner?.login || "",
    private: Boolean(repo.private),
    url: repo.html_url,
    description: repo.description || "",
    defaultBranch: repo.default_branch || "main",
    language: repo.language || "",
    updatedAt: repo.updated_at || "",
    pushedAt: repo.pushed_at || "",
    stars: Number(repo.stargazers_count || 0),
    archived: Boolean(repo.archived)
  }));
  return json(request, env, { totalCount: result.total_count || repositories.length, repositories, page });
}
async function handleRequest(request, env) {
  const url = new URL(request.url);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders(request, env) });
  if (url.pathname === "/health" && request.method === "GET") return json(request, env, { ok: true, service: "Echo Connect API", database: Boolean(env.DB) });
  if (url.pathname === "/api/config" && request.method === "GET") {
    return json(request, env, {
      githubConfigured: isConfigured(env),
      installUrl: env.GITHUB_APP_SLUG ? "https://github.com/apps/" + encodeURIComponent(env.GITHUB_APP_SLUG) + "/installations/new" : null
    });
  }
  if (url.pathname === "/auth/github/start" && request.method === "GET") return handleGithubStart(request, env);
  if (url.pathname === "/auth/github/callback" && request.method === "GET") return handleGithubCallback(request, env);
  if (url.pathname === "/api/auth/exchange" && request.method === "POST") return handleExchange(request, env);
  if (url.pathname === "/api/auth/me" && request.method === "GET") return handleAuthMe(request, env);
  if (url.pathname === "/api/auth/logout" && request.method === "POST") return handleLogout(request, env);
  if (url.pathname === "/api/github/installations" && request.method === "GET") return handleInstallations(request, env);
  if (url.pathname === "/api/github/repositories" && request.method === "GET") return handleRepositories(request, env, url);
  return json(request, env, { error: "Not found." }, 404);
}
export default {
  async fetch(request, env) {
    try {
      return await handleRequest(request, env);
    } catch (error) {
      const status = error instanceof HttpError ? error.status : 500;
      const message = status >= 500 ? "Echo Connect encountered a server error. Try again shortly." : error.message;
      return json(request, env, { error: message }, status);
    }
  }
};