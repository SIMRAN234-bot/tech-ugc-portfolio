import { jsonRes, signToken, verifyPasscode } from "./_auth.mjs";

export default async (request) => {
  if (request.method !== "POST") {
    return jsonRes(405, { error: "Method not allowed" });
  }
  let body;
  try {
    body = await request.json();
  } catch {
    return jsonRes(400, { error: "Invalid JSON" });
  }
  const { configured, ok } = verifyPasscode(body?.passcode || "");
  if (!configured) {
    return jsonRes(500, { error: "OWNER_PASSCODE is not set in Netlify Environment Variables." });
  }
  if (!ok) {
    return jsonRes(401, { error: "Incorrect owner passcode." });
  }
  return jsonRes(200, { token: signToken() });
};
