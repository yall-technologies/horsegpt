// Loans being paid back: the payments ahead and the ones made. The database works out each payment; this reads them. Pure.
const ROUNDING_CENTS = 500;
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
/** What a loan can be tied to. loanId: the loan that already uses that debt. */
export type LoanChoices = { debts: { id: string; name: string; loanId: string | null }[]; applications: { id: string; name: string }[] };
/** The last payment, when it is bigger than the one before it: what was typed as the payment didn't pay the loan off in time. */
export function bigLast(l: Pick<Loan, "payments">): Payment | null {
  const left = l.payments.filter((p) => !p.paidOn), last = left.at(-1), before = left.at(-2);
  return last && before && totalOf(last) > totalOf(before) + ROUNDING_CENTS ? last : null;
}
