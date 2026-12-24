// What a member costs and brings in each month. Pure, so it is unit tested. All money in cents.
export type PlanCost = { slug: string; name: string; members: number; paying: number; money_cents: number; ai_cents: number; ai_calls: number };
export type CostReport = {
  plans: PlanCost[]; no_member_ai_cents: number; unpriced_calls: number; card_fee_share: number | null;
  bills: { hosting: number | null; texts: number | null; other: number | null };
};
export type PlanMargin = { slug: string; name: string; members: number; paying: number; money: number; fees: number; ai: number; share: number; left: number; costEach: number | null; leftEach: number | null };

const CENTS = 100;
const BILL_WORDS = { hosting: "hosting", texts: "texts and email", other: "other running costs" } as const;

/** Bills nobody has typed in yet. The page must name them, so a margin never looks better than it is. */
export function missingBills(r: CostReport): string[] {
  const bills = (Object.keys(BILL_WORDS) as (keyof typeof BILL_WORDS)[]).filter((k) => r.bills[k] === null).map((k) => BILL_WORDS[k]);
  return r.card_fee_share === null ? [...bills, "card fees"] : bills;
}

/** Each plan with its part of the shared bills. Bills and AI use not tied to a member are split evenly over all members. */
export function planMargins(r: CostReport): PlanMargin[] {
  const members = r.plans.reduce((n, p) => n + p.members, 0);
  const shared = Object.values(r.bills).reduce<number>((n, b) => n + (b ?? 0) * CENTS, 0) + r.no_member_ai_cents;
  return r.plans.map((p) => {
    const share = members ? (shared * p.members) / members : 0;
    const fees = p.money_cents * (r.card_fee_share ?? 0);
    const cost = p.ai_cents + fees + share;
    const left = p.money_cents - cost;
    const each = (n: number) => (p.members ? n / p.members : null);
    return { slug: p.slug, name: p.name, members: p.members, paying: p.paying, money: p.money_cents, fees, ai: p.ai_cents, share, left, costEach: each(cost), leftEach: each(left) };
  });
}

export function totalMargin(rows: PlanMargin[]): PlanMargin {
  const add = (k: "members" | "paying" | "money" | "fees" | "ai" | "share" | "left") => rows.reduce((n, r) => n + r[k], 0);
  const members = add("members"), left = add("left"), money = add("money");
  return { slug: "all", name: "All members", members, paying: add("paying"), money, fees: add("fees"), ai: add("ai"), share: add("share"), left,
    costEach: members ? (money - left) / members : null, leftEach: members ? left / members : null };
}
