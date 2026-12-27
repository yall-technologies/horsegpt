import Link from "next/link";
import { getTz } from "@core/config/tz";
import { Badge } from "@core/ui/badge";
import { EmptyState } from "@core/ui/empty-state";
import { dollars } from "@features/money";
import { pickBook } from "@features/money/server";
import { longDate, todayIn } from "@/lib/care-dates";
import { loanChoices } from "../data/loan-choices";
import { loansOf } from "../data/loans";
import { EVERY, nextOf, totalOf, type Loan } from "../domain/loan";
import { amount, Own } from "./facts";
import { Failed, FundFrame, FundGate, LookOnly } from "./frame";
import { LoanSheet } from "./loan-forms";

type Search = Promise<{ book?: string }>;

function LoanCard({ l, today }: { l: Loan; today: string }) {
  const next = nextOf(l), late = Boolean(next && next.dueOn < today);
  return (
    <li className="grid gap-1 rounded-[16px] border border-line bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="min-w-0 text-[18px]"><Link href={`/fund/loans/${l.id}`} className="long-text inline-flex min-h-12 items-center"><Own>{l.name}</Own></Link></h3>{l.owedCents === 0 ? <Badge tone="ok">Paid off</Badge> : <span className="font-semibold">{amount(l.owedCents)}</span>}</div>
      {l.lender && <p className="long-text text-muted"><Own>{l.lender}</Own></p>}
      {next && <p className={late ? "font-semibold text-error" : ""}><span>{late ? "Payment was due" : "Next payment"}</span> <span className="num">{longDate(next.dueOn)}</span>, <span className="num">{dollars(totalOf(next))}</span></p>}
      {next && <p className="text-muted"><span>{EVERY[l.every]}</span>, <span className="num">{l.ratePct}%</span></p>}
    </li>
  );
}

async function List({ searchParams }: { searchParams: Search }) {
  const got = await pickBook((await searchParams).book), { book } = got;
  const frame = (children: React.ReactNode, action?: React.ReactNode) => <FundFrame title="Loans" sub="Every payment day, how much of it is interest, and what is left." tab="loans" books={got} action={action}>{children}</FundFrame>;
  if (!book.canChange) return frame(<LookOnly />);
  const [{ state, rows }, { failed, choices }, tz] = await Promise.all([loansOf(book), loanChoices(book), getTz()]);
  if (state !== "ok" || failed) return frame(<Failed what="Your loans didn't load." />);
  const add = <LoanSheet barnId={book.barnId} choices={choices} />;
  if (!rows.length) return frame(<EmptyState icon="wallet" title="No loans yet" body="Add a loan you're paying back. You get every payment day and a reminder before the next one."><div className="text-left">{add}</div></EmptyState>);
  const today = todayIn(tz), open = rows.filter((l) => l.owedCents > 0), done = rows.filter((l) => l.owedCents === 0);
  return frame((
    <>
      <ul className="grid gap-3" aria-label="Your loans">{[...open, ...done].map((l) => <LoanCard key={l.id} l={l} today={today} />)}</ul>
      <p className="flex justify-between gap-3 font-semibold"><span>Owed in all</span>{amount(open.reduce((sum, l) => sum + l.owedCents, 0))}</p>
    </>
  ), add);
}
export const LoansPage = ({ searchParams }: { searchParams: Search }) => <FundGate>{() => <List searchParams={searchParams} />}</FundGate>;
