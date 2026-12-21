import crypto from "node:crypto";

const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export function jsonRes(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store, no-cache, must-revalidate",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

function getEnv(name) {
  try {
    if (typeof Netlify !== "undefined" && Netlify?.env?.get) {
      const v = Netlify.env.get(name);
      if (v !== undefined && v !== null && v !== "") return String(v).trim();
    }
  } catch {}
  return String(process.env[name] || "").trim();
}

function getSecret() {
  const s = getEnv("SESSION_SECRET");
  if (s.length >= 16) return s;
  // Derive safely only if OWNER_PASSCODE is set and SESSION_SECRET wasn't provided yet
  const pw = getEnv("OWNER_PASSCODE");
  if (!pw) return "";
  return crypto.createHash("sha256").update(`ugc-hmac-v1:${pw}`).digest("hex");
}

function sha256Buf(str) {
  return crypto.createHash("sha256").update(String(str || "").trim(), "utf8").digest();
}

export function verifyPasscode(candidate) {
  const expected = getEnv("OWNER_PASSCODE");
  if (!expected) return { configured: false, ok: false };
  const a = sha256Buf(candidate);
  const b = sha256Buf(expected);
  return { configured: true, ok: crypto.timingSafeEqual(a, b) };
}

export function signToken() {
  const secret = getSecret();
  if (!secret) throw new Error("Missing SESSION_SECRET / OWNER_PASSCODE env var.");
  const payload = Buffer.from(
    JSON.stringify({ role: "owner", exp: Date.now() + TOKEN_TTL_MS }),
    "utf8",
  ).toString("base64url");
  const sig = crypto.createHmac("sha256", secret).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyTokenFromRequest(request) {
  const secret = getSecret();
  if (!secret) return false;
  const auth = request.headers.get("authorization") || "";
  if (!auth.startsWith("Bearer ")) return false;
  const token = auth.slice(7).trim();
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expectedSig = crypto.createHmac("sha256", secret).update(payload).digest("base64url");
  const a = Buffer.from(sig, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    return data.role === "owner" && typeof data.exp === "number" && data.exp > Date.now();
  } catch {
    return false;
  }
}

export function githubConfig() {
  const token = getEnv("GITHUB_TOKEN");
  let repo = getEnv("GITHUB_REPO") || "SIMRAN234-bot/tech-ugc-portfolio";
  repo = repo.replace(/^https?:\/\/github\.com\//i, "").replace(/\.git$/i, "").replace(/^\/+|\/+$/g, "");
  const branch = getEnv("GITHUB_BRANCH") || "main";
  return { token, repo, branch };
}

export async function githubFetch(apiPath, options = {}) {
  const { token } = githubConfig();
  if (!token) throw new Error("GITHUB_TOKEN is not configured in Netlify Environment Variables.");
  return fetch(`https://api.github.com${apiPath}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "tech-ugc-portfolio-netlify",
      ...(options.headers || {}),
    },
  });
}
