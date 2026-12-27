import Link from "next/link";
import { getTz } from "@core/config/tz";
import { EmptyState } from "@core/ui/empty-state";
import { ButtonLink } from "@core/ui/button";
import { dollars, type Book } from "@features/money";
import { pickBook } from "@features/money/server";
import { longDate, todayIn } from "@/lib/care-dates";
import { SHOWN } from "../config/limits";
import { applicationsOf } from "../data/applications";
import { loansOf } from "../data/loans";
import { lossesOf } from "../data/losses";
import { programs } from "../data/programs";
import { inOrder, type Application } from "../domain/application";
import { nextOf, totalOf } from "../domain/loan";
import { lossDue } from "../domain/program";
import { StatusBadge } from "./badges";
import { Own } from "./facts";
import { Failed, FundFrame, FundGate, LookOnly } from "./frame";
import { StartSheet } from "./application-forms";

type Search = Promise<{ book?: string }>;
type Coming = { key: string; day: string; href: string; what: string; name: string; cents?: number };

/** What has a date ahead in this book: applications, loss notices and loan payments, the nearest first. Overdue ones stay on top. */
async function comingUp(book: Book, apps: Application[]): Promise<{ failed: boolean; list: Coming[] }> {
  const [losses, loans, all] = await Promise.all([lossesOf(book), loansOf(book), programs()]);
  const list: Coming[] = [
    ...apps.flatMap((a) => (a.status === "gathering" && a.dueOn ? [{ key: a.id, day: a.dueOn, href: `/fund/applications/${a.id}`, what: "Last day to apply", name: a.name }] : [])),
    ...losses.rows.flatMap((l) => {
      const p = all.rows.find((x) => x.id === l.programId), day = p && !l.toldOn ? lossDue(p, l.day) : null;
      return day ? [{ key: l.id, day, href: `/fund/losses/${l.id}`, what: "Last day to report a loss", name: l.what }] : [];
    }),
    ...loans.rows.flatMap((l) => { const p = nextOf(l); return p ? [{ key: l.id, day: p.dueOn, href: `/fund/loans/${l.id}`, what: "Loan payment", name: l.name, cents: totalOf(p) }] : []; }),
  ];
  return { failed: [losses, loans, all].some((x) => x.state !== "ok"), list: list.sort((a, b) => a.day.localeCompare(b.day)).slice(0, SHOWN.next) };
}

function ComingUp({ list, failed, today }: { list: Coming[]; failed: boolean; today: string }) {
  if (failed) return <p role="alert" className="font-semibold">Some dates didn&apos;t load. Reload the page to check them.</p>;
  if (!list.length) return null;
  return (
    <section aria-labelledby="f-next">
      <h2 id="f-next" className="mb-2 text-[19px]">Coming up</h2>
      <ul className="rounded-[16px] border border-line bg-card px-4">
        {list.map((c) => (
          <li key={c.key} className="border-b border-line last:border-b-0">
            <Link href={c.href} className="flex min-h-14 flex-wrap items-center justify-between gap-x-4 py-2 no-underline">
              <span className="min-w-0"><span className="block font-semibold">{c.what}</span><span className="long-text line-clamp-2" data-no-translate>{c.name}</span></span>
              <span className={c.day < today ? "font-semibold text-error" : ""}>{c.day < today && <span>Past: </span>}<span className="num">{longDate(c.day)}</span>{c.cents !== undefined && <span className="num block text-right">{dollars(c.cents)}</span>}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ApplicationCard({ a }: { a: Application }) {
  const done = a.papers.filter((p) => p.done).length;
  return (
    <li className="grid gap-1 rounded-[16px] border border-line bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="min-w-0 text-[18px]"><Link href={`/fund/applications/${a.id}`} className="long-text inline-flex min-h-12 items-center"><Own>{a.name}</Own></Link></h3><StatusBadge status={a.status} /></div>
      {a.papers.length > 0 && <p><span className="num">{`${done} / ${a.papers.length}`}</span> <span>papers ready</span></p>}
      {a.status === "gathering" && a.dueOn && <p className="text-muted"><span>Last day</span> <span className="num">{longDate(a.dueOn)}</span></p>}
      {a.status !== "gathering" && a.sentOn && <p className="text-muted"><span>Sent</span> <span className="num">{longDate(a.sentOn)}</span></p>}
    </li>
  );
}

async function Home({ searchParams }: { searchParams: Search }) {
  const got = await pickBook((await searchParams).book), { book } = got;
  const frame = (children: React.ReactNode, action?: React.ReactNode) => <FundFrame title="FarmFund" sub="Farm loans, grants, disaster help and scholarships, with your papers ready." tab="home" books={got} action={action}>{children}</FundFrame>;
  if (!book.canChange) return frame(<LookOnly />);
  const [{ state, rows }, tz] = await Promise.all([applicationsOf(book), getTz()]);
  if (state !== "ok") return frame(<Failed what="Your applications didn't load." />);
  const next = await comingUp(book, rows), today = todayIn(tz);
  const start = <StartSheet barnId={book.barnId} />;
  return frame((
    <>
      <ComingUp {...next} today={today} />
      {rows.length === 0 ? (
        <EmptyState icon="file" title="No applications yet" body="Find a program that may fit and start its list of papers. Or add one you already know about.">
          <div className="flex flex-wrap justify-center gap-2 text-left"><ButtonLink href="/fund/programs" variant="primary">See the programs</ButtonLink>{start}</div>
        </EmptyState>
      ) : <ul className="grid gap-3" aria-label="Your applications">{inOrder(rows).map((a) => <ApplicationCard key={a.id} a={a} />)}</ul>}
    </>
  ), rows.length > 0 && start);
}
export const FundHomePage = ({ searchParams }: { searchParams: Search }) => <FundGate>{() => <Home searchParams={searchParams} />}</FundGate>;
