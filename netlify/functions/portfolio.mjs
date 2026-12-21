import {
  githubConfig,
  githubFetch,
  jsonRes,
  verifyTokenFromRequest,
} from "./_auth.mjs";

const DATA_FILE_PATH = "public/data.json";

async function readDataFileFromGitHub() {
  const { repo, branch } = githubConfig();
  const res = await githubFetch(`/repos/${repo}/contents/${DATA_FILE_PATH}?ref=${encodeURIComponent(branch)}`);
  if (!res.ok) {
    throw new Error(`Could not read ${DATA_FILE_PATH} from GitHub (${res.status}).`);
  }
  const json = await res.json();
  const content = Buffer.from(json.content, "base64").toString("utf8");
  return { sha: json.sha, data: JSON.parse(content) };
}

export default async (request) => {
  if (request.method === "GET") {
    try {
      const { data } = await readDataFileFromGitHub();
      return jsonRes(200, data);
    } catch (err) {
      return jsonRes(500, { error: String(err?.message || err) });
    }
  }

  if (request.method === "PUT") {
    if (!verifyTokenFromRequest(request)) {
      return jsonRes(401, { error: "Owner authentication required." });
    }
    let payload;
    try {
      payload = await request.json();
      if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        throw new Error("Invalid object");
      }
    } catch {
      return jsonRes(400, { error: "Invalid JSON payload." });
    }
    delete payload._meta;

    try {
      const { repo, branch } = githubConfig();
      let sha = undefined;
      try {
        const cur = await githubFetch(`/repos/${repo}/contents/${DATA_FILE_PATH}?ref=${encodeURIComponent(branch)}`);
        if (cur.ok) {
          const curJson = await cur.json();
          sha = curJson.sha;
        }
      } catch {
        // file may not exist yet
      }

      const encoded = Buffer.from(JSON.stringify(payload, null, 2), "utf8").toString("base64");
      const putRes = await githubFetch(`/repos/${repo}/contents/${DATA_FILE_PATH}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: "Update portfolio from Owner Studio",
          content: encoded,
          branch,
          ...(sha ? { sha } : {}),
        }),
      });
      if (!putRes.ok) {
        const errTxt = await putRes.text();
        return jsonRes(502, { error: `GitHub commit failed (${putRes.status}): ${errTxt.slice(0, 180)}` });
      }
      const out = await putRes.json();
      const shortSha = (out?.commit?.sha || "").slice(0, 7);
      return jsonRes(200, {
        ok: true,
        revision: shortSha || "saved",
        commitUrl: out?.commit?.html_url || "",
        mode: "github",
      });
    } catch (err) {
      return jsonRes(500, { error: String(err?.message || err) });
    }
  }

  return jsonRes(405, { error: "Method not allowed" });
};
