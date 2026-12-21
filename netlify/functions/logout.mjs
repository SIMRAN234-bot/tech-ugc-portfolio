import { jsonRes } from "./_auth.mjs";

export default async () => {
  return jsonRes(200, { ok: true });
};
