// One cash transfer in a member's own words: who, what, and the amount with its sign.
export type TransferRow = {
  id: string; from_owner_id: string; to_owner_id: string | null; to_handle: string | null;
  kind: string; amount_cents: number; status: string; created_at: string;
};
export type TransferLine = { id: string; title: string; detail: string; amount: string };

const CENTS_PER_DOLLAR = 100;
const STATUS: Record<string, string> = { pending: "Pending", held: "On hold", released: "Done", failed: "Didn't go through" };

export function transferLine(row: TransferRow, userId: string): TransferLine {
  const incoming = row.to_owner_id === userId || row.kind === "onramp";
  const who = row.to_handle ? `@${row.to_handle}` : "a member";
  const title = row.kind === "onramp" ? "Added money"
    : row.kind === "sub_deduct" ? "Plan payment"
    : row.kind === "request" ? (incoming ? "Money request" : `Asked ${who}`)
    : row.kind === "split" ? "Split bill"
    : incoming ? "Received" : `Sent to ${who}`;
  const dollars = (row.amount_cents / CENTS_PER_DOLLAR).toLocaleString("en-US", { style: "currency", currency: "USD" });
  const sign = row.kind === "request" ? "" : incoming ? "+" : "-";
  const day = new Date(row.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  return { id: row.id, title, detail: `${STATUS[row.status] ?? "Pending"} · ${day}`, amount: `${sign}${dollars}` };
}
