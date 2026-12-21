import { jsonRes, verifyTokenFromRequest } from "./_auth.mjs";

export default async (request) => {
  if (request.method === "POST") {
    return jsonRes(200, { ok: true });
  }
  return jsonRes(200, { authenticated: verifyTokenFromRequest(request) });
};
