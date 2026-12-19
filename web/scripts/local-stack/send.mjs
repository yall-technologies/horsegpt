// Reply helpers: JSON answers and file downloads with range support.
import { existsSync, readFileSync } from "node:fs";

// ---------------------------------------------------------------- server
export function send(res, status, data) {
  if (data === null || status === 204) { res.writeHead(status === 200 && data === null ? 200 : status, { "content-type": "application/json" }); return res.end(status === 204 ? undefined : "null"); }
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(data));
}
export function sendFile(res, file, req) {
  if (!existsSync(file)) throw new ApiError(400, "not_found", "Object not found");
  const data = readFileSync(file);
  // Like Supabase storage, answer byte-range requests: a browser can't seek in a video without them.
  const range = /^bytes=(\d*)-(\d*)$/.exec(String(req?.headers?.range ?? ""));
  if (range && (range[1] || range[2])) {
    const start = range[1] ? Number(range[1]) : Math.max(0, data.length - Number(range[2]));
    const end = range[1] && range[2] ? Math.min(Number(range[2]), data.length - 1) : data.length - 1;
    if (start > end || start >= data.length) { res.writeHead(416, { "content-range": `bytes */${data.length}` }); return res.end(); }
    res.writeHead(206, { "content-type": "application/octet-stream", "accept-ranges": "bytes", "content-range": `bytes ${start}-${end}/${data.length}`, "content-length": end - start + 1 });
    return res.end(data.subarray(start, end + 1));
  }
  res.writeHead(200, { "content-type": "application/octet-stream", "accept-ranges": "bytes", "content-length": data.length });
  res.end(data);
}
