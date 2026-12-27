// The settlement lines from the database, grouped and named in plain words.
export type SettleRow = { line: string; amount_cents: number | string };
export type SettleGroup = { title: string; rows: { key: string; label: string; cents: number }[] };

const GROUPS: [string, [string, string][]][] = [
  ["Coming in", [["fees", "Entry fees charged"], ["extras", "Stalls and extras charged"], ["taken", "Cash, checks and your own card reader"], ["card", "Card payments made online"]]],
  ["Going out", [["purses", "Purses for all classes"], ["added", "Added money inside those purses"], ["won", "Winnings in official results"], ["paid", "Prize money written down as paid"],
    ["refunds", "Refunds"], ["credits", "Credit given, less credit used here"], ["expenses", "Expenses"], ["corrections", "Corrections and other lines"]]],
  ["Still open", [["left_to_collect", "Fees and extras still to collect"], ["left_to_pay", "Prize money still to hand over"], ["unclaimed", "Checks not cashed for a long time"],
    ["purse_gap", "Purse money not in official results"]]],
  ["What the office keeps", [["office_keeps", "Office keeps"], ["in_hand", "Money the book says you have"]]],
];

export function settlement(rows: SettleRow[]): { groups: SettleGroup[]; openClasses: number; purseGap: number } {
  const by = new Map(rows.map((r) => [r.line, Number(r.amount_cents)]));
  const groups = GROUPS.map(([title, lines]) => ({
    title, rows: lines.flatMap(([key, label]) => { const cents = by.get(key); return cents === undefined ? [] : [{ key, label, cents }]; }),
  }));
  return { groups, openClasses: by.get("open_classes") ?? 0, purseGap: by.get("purse_gap") ?? 0 };
}
