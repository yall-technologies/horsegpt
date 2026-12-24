// A small stand-in for Stripe: it holds notices, signs and sends them, and can stop answering on purpose.
import { createHmac } from "node:crypto";
import { createServer } from "node:http";

const DOORS = { plans: "/api/stripe/webhook", connect: "/api/webhooks/stripe" };
const seconds = () => Math.floor(Date.now() / 1000);

export async function fakeStripe({ port, app, secret }) {
  const events = new Map();
  const refunds = new Map(); // repeat key -> the refund already made, the way Stripe remembers it
  let silent = 0; // how many of the next calls get no answer at all
  let refuse = false;
  const server = createServer((req, res) => {
    if (req.method === "POST" && req.url === "/v1/refunds") {
      const key = req.headers["idempotency-key"];
      if (!refuse && !refunds.has(key)) refunds.set(key, { id: `re_${key.replace(/\W/g, "").slice(-24)}`, object: "refund", status: "succeeded" });
    }
    if (silent > 0) { silent--; return; }
    if (req.method === "POST" && req.url === "/v1/refunds") {
      res.writeHead(refuse ? 400 : 200, { "content-type": "application/json" });
      res.end(JSON.stringify(refuse ? { error: { message: "This charge is too old to refund." } } : refunds.get(req.headers["idempotency-key"])));
      return;
    }
    const found = events.get(req.url.split("/").pop());
    res.writeHead(found ? 200 : 404, { "content-type": "application/json" });
    res.end(JSON.stringify(found ?? { error: { message: "No such object" } }));
  });
  await new Promise((r) => server.listen(port, "127.0.0.1", r));

  const sign = (body, key, at) => `t=${at},v1=${createHmac("sha256", key).update(`${at}.${body}`).digest("hex")}`;
  /** Sends the signed notice to the app, the way Stripe does. */
  async function send(event, { door = "plans", key = secret, at = seconds() } = {}) {
    const body = JSON.stringify({ id: event.id, type: event.type, livemode: false });
    const started = Date.now();
    const res = await fetch(app + DOORS[door], { method: "POST", body, headers: { "stripe-signature": sign(body, key, at) } });
    return { status: res.status, result: (await res.json().catch(() => ({}))).result ?? null, ms: Date.now() - started };
  }
  return {
    send, seconds,
    make: (id, type, object, created = seconds()) => ({ id, type, livemode: false, created, data: { object } }),
    /** Stripe knows the notice, and the bill or payment inside it. */
    keep: (event) => { events.set(event.id, event); if (event.data.object.id) events.set(event.data.object.id, event.data.object); return event; },
    goSilent: (calls) => { silent = calls; },
    refuseRefunds: (on) => { refuse = on; },
    refundCount: () => refunds.size,
    close: () => server.closeAllConnections() ?? server.close(),
  };
}
