// Sits between the app and a service it depends on, and breaks it on purpose. Test copies only: it listens on
// this computer and refuses to stand in front of anything that isn't on this computer.
import http from "node:http";
import https from "node:https";

const LOCAL = new Set(["127.0.0.1", "localhost"]);
const LOST = 502;
export const FAULTS = ["ok", "down", "errors", "slow", "stuck"];

/** down: nothing answers. errors: every answer is a 500. slow: right answers, late. stuck: takes the question, never answers. */
export async function faultProxy({ port, target, slowMs, tls }) {
  const to = new URL(target);
  if (!LOCAL.has(to.hostname)) throw new Error("The failure drill only runs against a test copy on this computer.");
  const state = { fault: "ok", only: null, seen: 0 };
  const waiting = new Set();
  const forward = (req, res) => {
    const out = http.request({ hostname: to.hostname, port: to.port, path: req.url, method: req.method, headers: { ...req.headers, host: to.host } }, (back) => {
      res.writeHead(back.statusCode ?? LOST, back.headers);
      back.pipe(res);
    });
    out.on("error", () => res.destroy());
    req.pipe(out);
  };
  const answer = (req, res) => {
    const hit = state.fault !== "ok" && (!state.only || state.only.test(req.url));
    if (!hit) return forward(req, res);
    state.seen += 1;
    if (state.fault === "down") return req.socket.destroy();
    if (state.fault === "errors") {
      res.writeHead(500, { "content-type": "application/json" });
      return res.end(JSON.stringify({ code: "XX000", message: "drill: the service failed" }));
    }
    if (state.fault === "slow") return void setTimeout(() => forward(req, res), slowMs);
    waiting.add(req.socket);
    req.socket.on("close", () => waiting.delete(req.socket));
  };
  const server = tls ? https.createServer(tls, answer) : http.createServer(answer);
  await new Promise((ready) => server.listen(port, "127.0.0.1", ready));
  return {
    set(fault, only = null) {
      if (!FAULTS.includes(fault)) throw new Error(`No such fault: ${fault}`);
      Object.assign(state, { fault, only, seen: 0 });
      if (fault === "ok") for (const s of waiting) s.destroy();
    },
    seen: () => state.seen,
    close: () => { server.closeAllConnections(); server.close(); },
  };
}
