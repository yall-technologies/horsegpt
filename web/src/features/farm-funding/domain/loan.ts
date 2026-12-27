export const EVERY = { month: "Every month", quarter: "Every three months", half: "Twice a year", year: "Once a year" } as const;
export type Every = keyof typeof EVERY;
export const EVERY_KEYS = Object.keys(EVERY) as Every[];
export type Payment = { id: string; n: number; dueOn: string; interestCents: number; principalCents: number; leftCents: number; paidOn: string | null };
export type Loan = { id: string; barnId: string | null; ownerId: string; assetId: string | null; applicationId: string | null; name: string; lender: string | null; owedCents: number; ratePct: number; every: Every; notes: string | null; payments: Payment[] };

export const totalOf = (p: Pick<Payment, "interestCents" | "principalCents">) => p.interestCents + p.principalCents;
export const nextOf = (l: Pick<Loan, "payments">): Payment | null => l.payments.find((p) => !p.paidOn) ?? null;
export const lastPaid = (l: Pick<Loan, "payments">): Payment | null => l.payments.filter((p) => p.paidOn).at(-1) ?? null;
/** What is still to come: how many payments, and how much of them is interest. */
export function ahead(l: Pick<Loan, "payments">) {
  const left = l.payments.filter((p) => !p.paidOn);
  return { count: left.length, interestCents: left.reduce((s, p) => s + p.interestCents, 0), ends: left.at(-1)?.dueOn ?? null };
}
