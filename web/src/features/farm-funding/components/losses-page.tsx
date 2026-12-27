import Link from "next/link";
import { getTz } from "@core/config/tz";
import { EmptyState } from "@core/ui/empty-state";
import { pickBook } from "@features/money/server";
import { longDate, todayIn } from "@/lib/care-dates";
import { formChoices } from "../data/form-choices";
import { lossesOf } from "../data/losses";
import { nameOf, type Choice } from "../domain/choices";
import { worthOf, type Loss } from "../domain/loss";
import { lossDue, type Program } from "../domain/program";
import { amount, Own } from "./facts";
import { Failed, FundFrame, FundGate, LookOnly } from "./frame";
import { LossSheet } from "./loss-forms";

type Search = Promise<{ book?: string }>;

function LossCard({ l, kinds, causes, program, today }: { l: Loss; kinds: Choice[]; causes: Choice[]; program: Program | undefined; today: string }) {
  const due = program && !l.toldOn ? lossDue(program, l.day) : null;
  return (
    <li className="grid gap-1 rounded-[16px] border border-line bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="min-w-0 text-[18px]"><Link href={`/fund/losses/${l.id}`} className="long-text line-clamp-3 min-h-12 content-center"><Own>{l.what}</Own></Link></h3>{amount(l.worthCents)}</div>
      <p className="text-muted"><span className="num">{longDate(l.day)}</span>, <span>{nameOf(kinds, l.kind)}</span>, <span>{nameOf(causes, l.cause)}</span></p>
      {due && <p className={due < today ? "font-semibold text-error" : "font-semibold"}><span>{due < today ? "The last day to report it has passed" : "Report it by"}</span> <span className="num">{longDate(due)}</span></p>}
      {l.toldOn && <p><span>You told the office</span> <span className="num">{longDate(l.toldOn)}</span></p>}
      {!program && <p>Pick a program to get its last day.</p>}
    </li>
  );
}

async function List({ searchParams }: { searchParams: Search }) {
  const got = await pickBook((await searchParams).book), { book } = got;
  const frame = (children: React.ReactNode, action?: React.ReactNode) => <FundFrame title="Losses" sub="What a storm, drought or illness took, with the proof an office asks for." tab="losses" books={got} action={action}>{children}</FundFrame>;
  if (!book.canChange) return frame(<LookOnly />);
  const [{ state, rows }, { choices, programs }, tz] = await Promise.all([lossesOf(book), formChoices(book), getTz()]);
  if (state !== "ok") return frame(<Failed what="Your losses didn't load." />);
  const today = todayIn(tz), add = <LossSheet barnId={book.barnId} today={today} choices={choices} />;
  if (!rows.length) return frame(<EmptyState icon="shield" title="No losses logged" body="If you lose animals, feed or grazing, log it the same day. Take photos before you clean up."><div className="text-left">{add}</div></EmptyState>);
  return frame((
    <>
      <ul className="grid gap-3" aria-label="Your losses">{rows.map((l) => <LossCard key={l.id} l={l} kinds={choices.kinds} causes={choices.causes} program={programs.find((p) => p.id === l.programId)} today={today} />)}</ul>
      <p className="flex justify-between gap-3 font-semibold"><span>Total</span>{amount(worthOf(rows))}</p>
    </>
  ), add);
}
export const LossesPage = ({ searchParams }: { searchParams: Search }) => <FundGate>{() => <List searchParams={searchParams} />}</FundGate>;
