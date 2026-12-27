// Shops: the basket kept on a device, and the booth's queue of sales waiting to send.
import { test } from "node:test";
import assert from "node:assert/strict";
import { addToBasket, basketCount, basketKey, parseBasket, setQty, BASKET_MAX_QTY } from "../../src/features/marketplace/domain/basket-rules.ts";
import { afterSend, changeDue, isBoothSale, lastSale, newSale, saleTotal, sendArgs, shopSales, staleSales, tryAgain, undoSale, waitingSales } from "../../src/features/feed-tack-store/domain/booth-queue.ts";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const LINES = [{ variant: A, qty: 2, title: "Lead rope", price_cents: 1250 }];
const sale = (key, at = "2026-05-01T12:00:00Z", shop = "s1") => newSale(shop, LINES, "cash", "  Pat  ", key, new Date(at));

test("a basket keeps only sizes and counts, and survives junk", () => {
  assert.deepEqual(parseBasket(null), []);
  assert.deepEqual(parseBasket("not json"), []);
  assert.deepEqual(parseBasket('{"variant":1}'), []);
  assert.deepEqual(parseBasket(JSON.stringify([{ variant: A, qty: 2, price_cents: 1 }, { variant: "nope", qty: 1 }, { variant: B, qty: 0 }, { variant: B, qty: "3" }, null])), [{ variant: A, qty: 2 }]);
});

test("adding joins the same size, setting none takes it out", () => {
  const one = addToBasket(addToBasket([], A, 1), A, 2);
  assert.deepEqual(one, [{ variant: A, qty: 3 }]);
  assert.equal(basketCount(addToBasket(one, B, 4)), 7);
  assert.deepEqual(setQty(one, A, 0), []);
  assert.equal(addToBasket([], A, BASKET_MAX_QTY + 1)[0].qty, BASKET_MAX_QTY);
});

test("totals and change due are worked out in whole cents", () => {
  assert.equal(saleTotal(LINES), 2500);
  assert.equal(changeDue(2500, 4000), 1500);
  assert.equal(changeDue(2500, 2500), 0);
  assert.equal(changeDue(2500, 2000), null);
  assert.equal(changeDue(2500, null), null);
});

test("rows from the old booth are passed over, and each shop sees its own sales oldest first", () => {
  const old = { offlineKey: "k", quoteCents: 500, status: "quoted" };
  assert.equal(isBoothSale(old), false);
  assert.equal(isBoothSale(null), false);
  const rows = [old, sale("late-sale", "2026-05-02T00:00:00Z"), sale("other-shop", undefined, "s2"), sale("early-sale")];
  assert.deepEqual(shopSales(rows, "s1").map((s) => s.offlineKey), ["early-sale", "late-sale"]);
});

test("a sale is sent with its own key and every line at the till's price and name", () => {
  const s = sale("key-12345");
  assert.equal(s.buyer, "Pat");
  assert.deepEqual(sendArgs(s), { shop: "s1", key: "key-12345", lines: LINES, how: "cash", buyer: "Pat", soldAt: "2026-05-01T12:00:00.000Z", voided: false });
});

test("no signal keeps a sale waiting; a refusal keeps it and says why; success marks it sent", () => {
  const s = sale("key-12345");
  const lost = afterSend(s, { ok: false, error: "", refused: false });
  assert.equal(lost.state, "waiting");
  assert.equal(lost.maybeSent, true);
  assert.equal(lost.problem, null);
  const no = afterSend(s, { ok: false, error: "That isn't switched on right now.", refused: true });
  assert.equal(no.problem, "That isn't switched on right now.");
  assert.equal(waitingSales([no]).length, 1);
  const yes = afterSend(no, { ok: true, id: "order-1" });
  assert.deepEqual([yes.state, yes.orderId, yes.problem], ["sent", "order-1", null]);
});

test("undo drops a sale that never left, and takes back one that may have", () => {
  const s = sale("key-12345");
  assert.equal(undoSale(s), null);
  const maybe = undoSale({ ...s, maybeSent: true });
  assert.deepEqual([maybe.voided, maybe.state], [true, "waiting"]);
  const sent = undoSale(afterSend(s, { ok: true, id: "order-1" }));
  assert.equal(sent.voided, true);
  assert.equal(afterSend(sent, { ok: true, id: "order-1" }), null);
  assert.equal(lastSale([s, sent]).voided, false);
});

test("only the newest sent sales are kept", () => {
  const sent = Array.from({ length: 12 }, (_, i) => ({ ...sale(`key-${100 + i}`), state: "sent" }));
  assert.deepEqual(staleSales([...sent, sale("still-waiting")]), ["key-100", "key-101"]);
});

test("a refused sale can be tried again: it stays, only the refusal is cleared", () => {
  const no = afterSend(sale("key-12345"), { ok: false, error: "That isn't yours to change.", refused: true });
  const again = tryAgain(no);
  assert.equal(again.problem, null);
  assert.deepEqual([waitingSales([again]).length, again.totalCents, again.lines], [1, 2500, LINES]);
});

test("the next member on the same phone doesn't get the basket of the one before", () => {
  assert.notEqual(basketKey("member-1", "s1"), basketKey("member-2", "s1"));
  assert.notEqual(basketKey("member-1", "s1"), basketKey("member-1", "s2"));
});
