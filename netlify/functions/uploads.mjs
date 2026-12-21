import { githubConfig, githubFetch, jsonRes, verifyTokenFromRequest } from "./_auth.mjs";

export default async (request) => {
  if (request.method === "GET") {
    if (!verifyTokenFromRequest(request)) {
      return jsonRes(401, { error: "Owner authentication required." });
    }
    const { repo, branch } = githubConfig();
    try {
      const res = await githubFetch(`/repos/${repo}/contents/public/images?ref=${encodeURIComponent(branch)}`);
      if (!res.ok) return jsonRes(200, { files: [] });
      const list = await res.json();
      const files = (Array.isArray(list) ? list : [])
        .filter((f) => f.type === "file")
        .map((f) => ({
          name: f.name,
          origName: f.name,
          url: `./images/${f.name}`,
          ext: f.name.includes(".") ? "." + f.name.split(".").pop().toLowerCase() : "",
          size: f.size || 0,
        }));
      return jsonRes(200, { files });
    } catch {
      return jsonRes(200, { files: [] });
    }
  }
  return jsonRes(405, { error: "Method not allowed" });
};
