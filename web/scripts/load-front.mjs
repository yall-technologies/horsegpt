// Test copy only: stands in front of a local PostgREST so the app can talk to it as if it were Supabase.
// Usage: PORT=4123 REST=http://127.0.0.1:4124 JWKS=/tmp/jwks.json SERVICE_JWT=... node scripts/load-front.mjs
import http from "node:http";
import { readFileSync } from "node:fs";

const { PORT = "4123", REST = "http://127.0.0.1:4124", JWKS, SERVICE_JWT, SERVICE_KEY = "mock-secret-key" } = process.env;
const REST_PREFIX = "/rest/v1";
const KEEP_OPEN = 200;
const jwks = JSON.stringify({ keys: JSON.parse(readFileSync(JWKS, "utf8")).keys });
const agent = new http.Agent({ keepAlive: true, maxSockets: KEEP_OPEN });
const rest = new URL(REST);
const isJwt = (v) => (v ?? "").split(".").length === 3;

function forward(req, res) {
  const headers = { ...req.headers, host: rest.host };
  if (!isJwt(headers.authorization)) delete headers.authorization; // the public key is not a sign-in
  if (headers.apikey === SERVICE_KEY && !headers.authorization) headers.authorization = `Bearer ${SERVICE_JWT}`;
  delete headers.apikey;
  const up = http.request({ agent, host: rest.hostname, port: rest.port, method: req.method, path: req.url.slice(REST_PREFIX.length) || "/", headers }, (r) => {
    res.writeHead(r.statusCode, r.headers);
    r.pipe(res);
  });
  up.on("error", () => { if (!res.headersSent) res.writeHead(502); res.end(); });
  req.pipe(up);
}

http.createServer((req, res) => {
  if (req.url.startsWith(`${REST_PREFIX}/`)) return forward(req, res);
  res.writeHead(200, { "content-type": "application/json" });
  res.end(req.url.startsWith("/auth/v1/.well-known/jwks.json") ? jwks : "{}");
}).listen(Number(PORT), "127.0.0.1", () => console.log(`load front on ${PORT}`));
