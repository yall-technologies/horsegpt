// Two card companies for tests. `stripe()` answers the web calls the app's own Stripe provider makes, remembering once-only keys the way
// Stripe does. `pretendCards()` is a made-up second company with its own ids and no Stripe in it. No money, no real calls.
const form = (body) => Object.fromEntries(new URLSearchParams(body ?? ""));
const says = (status, body) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

export function stripe() {
  Object.assign(process.env, { STRIPE_SECRET_KEY: "sk_test_made_up", STRIPE_MODE: "test" });
  const book = { pages: new Map(), refunds: [], subs: new Set(["sub_1"]), holds: new Map([["pi_1", "requires_capture"]]) };
  const once = new Map(), asked = [];
  let down = false;
  globalThis.fetch = async (url, init) => {
    const { pathname, searchParams } = new URL(url);
    const what = `${init.method} ${pathname.replace("/v1", "")}`, sent = form(init.body), key = init.headers["Idempotency-Key"];
    asked.push({ what, sent, key, query: Object.fromEntries(searchParams) });
    if (down) throw new Error("no signal");
    if (!/^Bearer sk_test_/.test(init.headers.Authorization)) return says(401, { error: { message: "bad key" } });
    if (key && once.has(key)) return says(200, once.get(key));
    const keep = (row) => { if (key) once.set(key, row); return says(200, row); };
    const id = pathname.split("/").at(-1), none = says(404, { error: { message: "No such thing" } });
    if (what === "POST /checkout/sessions") {
      const row = { id: `cs_test_${book.pages.size + 1}`, livemode: false, url: `https://pay.example/${book.pages.size + 1}`, payment_status: "unpaid", metadata: { event_id: sent["metadata[event_id]"] } };
      book.pages.set(row.id, row);
      return keep(row);
    }
    if (what.startsWith("GET /checkout/sessions/")) return book.pages.has(id) ? says(200, book.pages.get(id)) : none;
    if (what === "POST /customers") return keep({ id: "cus_1", livemode: false });
    if (what === "POST /billing_portal/sessions") return says(200, { url: `https://pay.example/account/${sent.customer}`, livemode: false });
    if (what.startsWith("GET /subscriptions/")) return book.subs.has(id) ? says(200, { id, status: "active", livemode: false }) : none;
    if (what.startsWith("DELETE /subscriptions/")) return book.subs.delete(id) ? says(200, { id, status: "canceled", livemode: false }) : none;
    const hold = /^(GET|POST) \/payment_intents\/([^/]+)(\/cancel)?$/.exec(what);
    if (hold) {
      const state = book.holds.get(hold[2]);
      if (hold[3] && state !== "requires_capture") return says(400, { error: { message: "can't cancel" } });
      if (hold[3]) book.holds.set(hold[2], "canceled");
      return says(200, { id: hold[2], status: book.holds.get(hold[2]), livemode: false });
    }
    if (what === "GET /refunds") return says(200, { data: book.refunds, has_more: false });
    if (what === "POST /refunds") {
      if (sent.payment_intent === "pi_empty") return says(402, { error: { message: "nothing left to refund" } });
      const row = { id: `re_${book.refunds.length + 1}`, status: "succeeded", metadata: { refund_request_id: sent["metadata[refund_request_id]"] } };
      book.refunds.push(row);
      return keep(row);
    }
    if (what.startsWith("GET /prices/")) return says(200, { id, livemode: false });
    if (what === "GET /webhook_endpoints") return says(200, { data: [{ url: "https://horsegpt.com/api/stripe/webhook", status: "enabled" }] });
    return none;
  };
  return { asked, pages: () => book.pages.size, refunds: () => book.refunds.length, goDown: () => { down = true; }, forgetKeys: () => once.clear() };
}

export function pretendCards(PaymentError) {
  const pages = new Map(), once = new Map(), refunds = new Map(), subs = new Set(["sub_1"]), holds = new Set(["pi_1"]);
  let down = false;
  const up = () => { if (down) throw new Error("no signal"); };
  const page = async (order, key) => {
    up();
    if (key && once.has(key)) return once.get(key);
    const row = { id: `page-${pages.size + 1}`, url: `https://other.example/${pages.size + 1}`, payment_status: "unpaid", order };
    pages.set(row.id, row);
    if (key) once.set(key, row);
    return row;
  };
  const find = async (id) => { up(); if (!pages.has(id)) throw new PaymentError("not found", 404); return pages.get(id); };
  const quiet = (f) => (...a) => f(...a).catch(() => null);
  return {
    pages: () => pages.size, refunds: () => refunds.size, goDown: () => { down = true; }, forgetKeys: () => once.clear(),
    provider: {
      name: "pretend", ready: () => true, quickReady: () => true,
      openCheckout: page, getCheckout: find, openQuickCheckout: quiet(page), getQuickCheckout: quiet(find),
      addCustomer: async (who, key) => { up(); if (!once.has(key)) once.set(key, { id: `member-${once.size}` }); return once.get(key); },
      openAccountPage: async (customer) => ({ url: `https://other.example/account/${customer}` }),
      getSubscription: async (id) => { up(); if (!subs.has(id)) throw new PaymentError("not found", 404); return { id, status: "active" }; },
      endSubscription: async (id) => { up(); subs.delete(id); },
      releaseHold: async (id) => { up(); holds.delete(id); return true; },
      async refund(job) {
        up();
        if (job.payment_intent === "pi_empty") throw new PaymentError("nothing left to refund", 402);
        if (!refunds.has(job.refund_id)) refunds.set(job.refund_id, { id: `back-${refunds.size + 1}`, status: "succeeded" });
        return refunds.get(job.refund_id);
      },
      getPrice: async () => ({ livemode: false }),
      noticeDoors: async () => [{ url: "https://horsegpt.com/api/pretend/notices", status: "enabled" }],
    },
  };
}
