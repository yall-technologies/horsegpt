// Uploads in pieces (TUS), the parts Supabase storage answers: start, "how much arrived?", the next piece.
import { randomUUID } from "node:crypto";
import { ApiError } from "./errors.mjs";

const uploads = new Map(); // id -> { bucket, name, size, bytes, upsert, sub }

export async function resumable(req, res, path, body, caller, store) {
  const reply = (status, headers = {}) => { res.writeHead(status, { "tus-resumable": "1.0.0", ...headers }); res.end(); };
  if (req.method === "POST") {
    const meta = Object.fromEntries(String(req.headers["upload-metadata"] ?? "").split(",").map((p) => { const [k, v] = p.trim().split(" "); return [k, Buffer.from(v ?? "", "base64").toString()]; }));
    if (!caller.claims.sub) throw new ApiError(403, "Unauthorized", "new row violates row-level security policy");
    const id = randomUUID();
    uploads.set(id, { bucket: meta.bucketName, name: meta.objectName, size: Number(req.headers["upload-length"]), bytes: Buffer.alloc(0), upsert: req.headers["x-upsert"] === "true", sub: caller.claims.sub });
    return reply(201, { location: `http://${req.headers.host}/storage/v1/upload/resumable/${id}` });
  }
  const up = uploads.get(path.split("/").pop());
  if (!up || up.sub !== caller.claims.sub) throw new ApiError(404, "not_found", "The file for this url was not found");
  if (req.method === "HEAD") return reply(200, { "upload-offset": String(up.bytes.length), "upload-length": String(up.size) });
  if (req.method === "PATCH") {
    if (Number(req.headers["upload-offset"]) !== up.bytes.length) throw new ApiError(409, "conflict", "Upload-Offset conflict");
    const bytes = Buffer.concat([up.bytes, body]);
    if (bytes.length >= up.size) await store(caller, up.bucket, up.name, bytes, up.upsert);
    up.bytes = bytes;
    return reply(204, { "upload-offset": String(bytes.length) });
  }
  throw new ApiError(404, "not_found", `not supported here: ${req.method} ${path}`);
}
