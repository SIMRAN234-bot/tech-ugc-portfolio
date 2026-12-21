import crypto from "node:crypto";
import path from "node:path";
import {
  githubConfig,
  githubFetch,
  jsonRes,
  verifyTokenFromRequest,
} from "./_auth.mjs";

const ALLOWED_IMAGE_EXTS = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif", ".avif", ".bmp"]);
const MAX_CLOUD_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MB Netlify Function limit

export default async (request) => {
  if (request.method !== "POST") {
    return jsonRes(405, { error: "Method not allowed" });
  }
  if (!verifyTokenFromRequest(request)) {
    return jsonRes(401, { error: "Owner authentication required." });
  }

  const rawName = decodeURIComponent(request.headers.get("x-filename") || "image.png");
  const origName = path.basename(rawName);
  const ext = path.extname(origName).toLowerCase();

  if (!ALLOWED_IMAGE_EXTS.has(ext)) {
    return jsonRes(400, {
      error: "Videos & large files should be uploaded to Cloudinary (free), then paste the https:// link here.",
    });
  }

  const arrBuf = await request.arrayBuffer();
  const buf = Buffer.from(arrBuf);
  if (buf.length === 0 || buf.length > MAX_CLOUD_IMAGE_BYTES) {
    return jsonRes(400, {
      error: "Image must be under 4 MB for direct GitHub upload (or upload larger media to Cloudinary free).",
    });
  }

  const storedName = `${crypto.randomUUID().replace(/-/g, "")}${ext}`;
  const repoPath = `public/images/${storedName}`;
  const { repo, branch } = githubConfig();

  try {
    const res = await githubFetch(`/repos/${repo}/contents/${repoPath}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: `Upload image ${origName} from Owner Studio`,
        content: buf.toString("base64"),
        branch,
      }),
    });
    if (!res.ok) {
      const errTxt = await res.text();
      return jsonRes(502, { error: `GitHub image upload failed (${res.status}): ${errTxt.slice(0, 160)}` });
    }
    return jsonRes(200, {
      url: `./images/${storedName}`,
      fileKey: "",
      fileName: origName,
      storedName,
    });
  } catch (err) {
    return jsonRes(500, { error: String(err?.message || err) });
  }
};
