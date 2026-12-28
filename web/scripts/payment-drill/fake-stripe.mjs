// A small stand-in for Stripe: it holds notices, signs and sends them, and can stop answering on purpose.
import { createHmac } from "node:crypto";
import { createServer } from "node:http";

const DOORS = { plans: "/api/stripe/webhook", connect: "/api/webhooks/stripe" };
const seconds = () => Math.floor(Date.now() / 1000);

export async function fakeStripe({ port, app, secret }) {
  const events = new Map();
  const refunds = []; // every refund made
  const keys = new Map(); // repeat key -> the refund it made; Stripe forgets these after about a day
  let silent = 0; // how many of the next calls get no answer at all
  let refuse = false;
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, "http://stripe"), key = req.headers["idempotency-key"];
    if (req.method === "POST" && url.pathname === "/v1/refunds") {
      let body = "";
      for await (const piece of req) body += piece;
      const f = new URLSearchParams(body);
      if (!refuse && !keys.has(key)) {
        const made = { id: `re_drill${refunds.length}${Date.now()}`, object: "refund", status: "succeeded", amount: Number(f.get("amount")), payment_intent: f.get("payment_intent"), metadata: { refund_request_id: f.get("metadata[refund_request_id]") } };
        refunds.push(made);
        keys.set(key, made);
      }
    }
    if (silent > 0) { silent--; return; }
    if (url.pathname === "/v1/refunds") {
      const no = refuse && req.method === "POST";
      res.writeHead(no ? 400 : 200, { "content-type": "application/json" });
      const listed = { data: refunds.filter((r) => r.payment_intent === url.searchParams.get("payment_intent")), has_more: false };
      res.end(JSON.stringify(no ? { error: { message: "This charge is too old to refund." } } : req.method === "GET" ? listed : keys.get(key)));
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
    /** A day passes: the repeat keys are gone, the refunds are not. */
    forgetKeys: () => keys.clear(),
    refundCount: () => refunds.length,
    close: () => server.closeAllConnections() ?? server.close(),
  };
}
