// Storage: files on disk, rows in storage.objects, checked against the storage policies.
import { join, dirname } from "node:path";
import { FILES } from "./config.mjs";
import { randomBytes, randomUUID } from "node:crypto";
import { ApiError } from "./errors.mjs";
import { sendFile, send } from "./send.mjs";
import { callerOf, asCaller } from "./db-access.mjs";
import { copyFileSync, mkdirSync, writeFileSync, rmSync } from "node:fs";

// ---------------------------------------------------------------- storage (files on disk, rows in storage.objects)
export const signedTokens = new Map();
 // token -> { bucket, name, exp }
export async function storage(req, res, url, body) {
  const caller = callerOf(req);
  const path = decodeURIComponent(url.pathname.replace(/^\/storage\/v1/, ""));
  const fileOf = (bucket, name) => join(FILES, bucket, name);
  const canSee = (bucket, name) => asCaller(caller, async (c) => (await c.query(`select 1 from storage.objects where bucket_id = $1 and name = $2`, [bucket, name])).rowCount > 0);
  const sign = (bucket, name, expiresIn) => {
    const token = randomBytes(16).toString("hex");
    signedTokens.set(token, { bucket, name, exp: Date.now() + Number(expiresIn ?? 600) * 1000 });
    return `/object/sign/${bucket}/${name.split("/").map(encodeURIComponent).join("/")}?token=${token}`;
  };
  let m;
  if ((m = /^\/object\/sign\/([^/]+)\/(.+)$/.exec(path)) && req.method === "GET") {
    const t = signedTokens.get(url.searchParams.get("token") ?? "");
    if (!t || t.bucket !== m[1] || t.name !== m[2] || t.exp < Date.now()) throw new ApiError(400, "InvalidJWT", "invalid signature");
    return sendFile(res, fileOf(m[1], m[2]), req);
  }
  if ((m = /^\/object\/sign\/([^/]+)\/(.+)$/.exec(path)) && req.method === "POST") {
    const input = JSON.parse(body.toString() || "{}");
    if (!(await canSee(m[1], m[2]))) throw new ApiError(400, "not_found", "Object not found");
    return send(res, 200, { signedURL: sign(m[1], m[2], input.expiresIn) });
  }
  if ((m = /^\/object\/sign\/([^/]+)$/.exec(path)) && req.method === "POST") {
    const input = JSON.parse(body.toString() || "{}");
    const out = [];
    for (const p of input.paths ?? []) out.push((await canSee(m[1], p)) ? { path: p, signedURL: sign(m[1], p, input.expiresIn), error: null } : { path: p, signedURL: null, error: "Either the object does not exist or you do not have access to it" });
    return send(res, 200, out);
  }
  if ((m = /^\/object\/(?:authenticated\/|public\/)?([^/]+)\/(.+)$/.exec(path)) && req.method === "GET") {
    if (!(await canSee(m[1], m[2]))) throw new ApiError(400, "not_found", "Object not found");
    return sendFile(res, fileOf(m[1], m[2]), req);
  }
  if (path === "/object/copy" && req.method === "POST") {
    const { bucketId, sourceKey, destinationKey } = JSON.parse(body.toString());
    if (!(await canSee(bucketId, sourceKey))) throw new ApiError(400, "not_found", "Object not found");
    await asCaller(caller, (c) => c.query(`insert into storage.objects (bucket_id, name, owner) values ($1, $2, $3)`, [bucketId, destinationKey, caller.claims.sub ?? null]));
    mkdirSync(dirname(fileOf(bucketId, destinationKey)), { recursive: true });
    copyFileSync(fileOf(bucketId, sourceKey), fileOf(bucketId, destinationKey));
    return send(res, 200, { Key: `${bucketId}/${destinationKey}`, Id: randomUUID() });
  }
  if ((m = /^\/object\/([^/]+)\/(.+)$/.exec(path)) && (req.method === "POST" || req.method === "PUT")) {
    const [, bucket, name] = m;
    let bytes = body;
    const ct = String(req.headers["content-type"] ?? "");
    if (ct.startsWith("multipart/form-data")) {
      const form = await new Response(body, { headers: { "content-type": ct } }).formData();
      const file = [...form.values()].find((v) => typeof v === "object");
      bytes = file ? Buffer.from(await file.arrayBuffer()) : Buffer.alloc(0);
    }
    const upsert = req.headers["x-upsert"] === "true" || req.method === "PUT";
    await asCaller(caller, async (c) => {
      const exists = (await c.query(`select 1 from storage.objects where bucket_id = $1 and name = $2`, [bucket, name])).rowCount > 0;
      if (exists && !upsert) throw new ApiError(400, "Duplicate", "The resource already exists");
      if (!exists) await c.query(`insert into storage.objects (bucket_id, name, owner) values ($1, $2, $3)`, [bucket, name, caller.claims.sub ?? null]);
    });
    mkdirSync(dirname(fileOf(bucket, name)), { recursive: true });
    writeFileSync(fileOf(bucket, name), bytes);
    return send(res, 200, { Key: `${bucket}/${name}`, Id: randomUUID() });
  }
  if ((m = /^\/object\/([^/]+)$/.exec(path)) && req.method === "DELETE") {
    const input = JSON.parse(body.toString() || "{}");
    const gone = await asCaller(caller, async (c) => (await c.query(`delete from storage.objects where bucket_id = $1 and name = any($2) returning name`, [m[1], input.prefixes ?? []])).rows);
    for (const r of gone) rmSync(fileOf(m[1], r.name), { force: true });
    return send(res, 200, gone.map((r) => ({ name: r.name, bucket_id: m[1] })));
  }
  throw new ApiError(404, "not_found", `not supported here: ${req.method} ${path}`);
}
