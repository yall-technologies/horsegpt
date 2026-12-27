// Booth sales kept on the device until the database has them. Each has a key made here, and the database keeps a
// key only once, so sending a sale again never makes a second one.
export type BoothHow = "cash" | "check" | "other";
export type BoothLine = { variant: string; qty: number; title: string; price_cents: number; taxed?: boolean };
/** What a store that uses CounterTop adds to a sale. The tax is the one the till showed, so it is kept even if the rate changes later. */
export type Till = { account: { id: string; name: string } | null; place: string | null; exempt: string | null; taxCents: number };
export type BoothSale = {
  offlineKey: string; shop: string; lines: BoothLine[]; how: BoothHow; buyer: string; soldAt: string; totalCents: number;
  state: "waiting" | "sent"; orderId: string | null; maybeSent: boolean; voided: boolean; problem: string | null; till?: Till;
};
/** ok: the database has it. refused: it said no, so nothing was saved. Otherwise we don't know. */
export type SendResult = { ok: true; id: string } | { ok: false; error: string; refused: boolean };

const SENT_KEPT = 10;

export const saleTotal = (lines: BoothLine[]) => lines.reduce((sum, l) => sum + l.price_cents * l.qty, 0);
/** Money to hand back; null while what was given doesn't cover the sale. */
export const changeDue = (total: number, given: number | null): number | null => (given === null || given < total ? null : given - total);

export function newSale(shop: string, lines: BoothLine[], how: BoothHow, buyer: string, offlineKey: string, at: Date, till?: Till): BoothSale {
  return { ...(till ? { till } : {}), offlineKey, shop, lines, how, buyer: buyer.trim(), soldAt: at.toISOString(), totalCents: saleTotal(lines) + (till?.taxCents ?? 0), state: "waiting", orderId: null, maybeSent: false, voided: false, problem: null };
}

/** The device may still hold rows from the old booth, which have no shop or lines. */
export function isBoothSale(row: unknown): row is BoothSale {
  const s = row as Partial<BoothSale> | null | undefined;
  return Boolean(s && typeof s.offlineKey === "string" && typeof s.shop === "string" && Array.isArray(s.lines) && typeof s.soldAt === "string");
}

export const shopSales = (rows: unknown[], shop: string): BoothSale[] =>
  rows.filter(isBoothSale).filter((s) => s.shop === shop).sort((a, b) => a.soldAt.localeCompare(b.soldAt));
export const waitingSales = (sales: BoothSale[]) => sales.filter((s) => s.state === "waiting");
export const lastSale = (sales: BoothSale[]): BoothSale | null => sales.filter((s) => !s.voided).at(-1) ?? null;

/** Undo: null means it never left this device, so just drop it. Otherwise it is marked and taken back at the next send. */
export const undoSale = (s: BoothSale): BoothSale | null =>
  s.state === "waiting" && !s.maybeSent ? null : { ...s, voided: true, state: "waiting", problem: null };

/** The sale after one try; null when there is nothing left to keep. */
export function afterSend(s: BoothSale, r: SendResult): BoothSale | null {
  if (r.ok) return s.voided ? null : { ...s, state: "sent", orderId: r.id, maybeSent: true, problem: null };
  return { ...s, maybeSent: r.refused ? s.maybeSent : true, problem: r.refused ? r.error : null };
}

/** Keys of old sent sales that can be forgotten: only the newest few are needed for undo. */
export const staleSales = (sales: BoothSale[]) => sales.filter((s) => s.state === "sent").slice(0, -SENT_KEPT).map((s) => s.offlineKey);

/** A refused sale, put back in line for another try. */
export const tryAgain = (s: BoothSale): BoothSale => ({ ...s, problem: null });

// The price and name go along: the money was taken at the till, so the sale is saved as the till had it.
export const sendArgs = (s: BoothSale) => ({
  shop: s.shop, key: s.offlineKey, lines: s.lines.map(({ variant, qty, title, price_cents }) => ({ variant, qty, title, price_cents })),
  how: s.how, buyer: s.buyer, soldAt: s.soldAt, voided: s.voided, ...(s.till ? { till: s.till } : {}),
});
export type SendArgs = ReturnType<typeof sendArgs>;
