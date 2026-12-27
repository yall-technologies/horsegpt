import Link from "next/link";
import { notFound } from "next/navigation";
import { getTz } from "@core/config/tz";
import { isUuid } from "@core/forms/read";
import { MoreBox } from "@core/ui/more-box";
import { PrintButton } from "@/components/riding/print-button";
import { ActButton, inBook, PrintArea, type Book } from "@features/money";
import { longDate, todayIn } from "@/lib/care-dates";
import { applicationDropAction } from "../actions/application-drop-action";
import { applicationsOf } from "../data/applications";
import { bookOf } from "../data/book";
import { programs } from "../data/programs";
import { PART_KEYS, type Application } from "../domain/application";
import { ApplicationSheet, PacketForm, PaperAdd } from "./application-forms";
import { StatusBadge } from "./badges";
import { amount, Fact, Own } from "./facts";
import { Failed, FundFrame, FundGate } from "./frame";
import { PacketParts } from "./packet-parts";
import { PaperList } from "./paper-list";

function Packet({ a, book, today }: { a: Application; book: Book; today: string }) {
  return (
    <PrintArea>
      <section aria-labelledby="a-packet" className="grid gap-5 rounded-[16px] border border-line bg-card p-4">
        <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><h2 id="a-packet" className="text-[21px]">Application packet</h2><p className="long-text font-semibold"><Own>{a.name}</Own></p><p className="num text-muted">{longDate(today)}</p></div><span className="no-print"><PrintButton /></span></div>
        <dl className="grid gap-1"><Fact label="Applying">{a.applicant && <Own>{a.applicant}</Own>}</Fact><Fact label="Amount asked for">{amount(a.askedCents)}</Fact></dl>
        {a.statement && <p className="long-text whitespace-pre-line" data-no-translate>{a.statement}</p>}
        <PacketParts book={book} parts={PART_KEYS.filter((k) => a.parts.includes(k))} />
        <p className="text-muted">Values are the figures the owner typed. HorseGPT did not check them and sends nothing for you.</p>
      </section>
    </PrintArea>
  );
}

async function One({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const got = isUuid(id) ? await bookOf("fund_applications", id) : null;
  if (!got) notFound();
  const back = { href: inBook("/fund", got.book), label: "All applications" };
  const [{ state, rows: [a] }, all, tz] = await Promise.all([applicationsOf(got.book, id), programs(), getTz()]);
  if (state !== "ok") return <FundFrame title="Application" back={back}><Failed what="This application didn't load." /></FundFrame>;
  if (!a) notFound();
  const program = all.rows.find((p) => p.id === a.programId), today = todayIn(tz);
  return (
    <FundFrame title="Application" back={back} sub={<Own>{a.name}</Own>} action={<StatusBadge status={a.status} />}>
      <div className="no-print grid gap-6">
        <dl className="grid gap-1">
          <Fact label="Last day to apply">{a.dueOn && <span className={a.status === "gathering" && a.dueOn < today ? "num text-error" : "num"}>{longDate(a.dueOn)}</span>}</Fact>
          <Fact label="Sent">{a.sentOn && a.status !== "gathering" && <span className="num">{longDate(a.sentOn)}</span>}</Fact>
          <Fact label="Amount asked for">{amount(a.askedCents)}</Fact><Fact label="Amount they gave">{amount(a.givenCents)}</Fact>
          <Fact label="Notes">{a.notes && <Own>{a.notes}</Own>}</Fact>
        </dl>
        {program && <p><Link href={`/fund/programs/${program.key}`} className="inline-flex min-h-12 items-center">About this program</Link></p>}
        <div className="flex flex-wrap items-start gap-2"><ApplicationSheet a={a} /><ActButton action={applicationDropAction} fields={{ id }} label="Remove" sure="Tap again to remove it" about={a.name} next={back.href} variant="ghost" /></div>
        <section aria-labelledby="a-papers" className="grid gap-3 rounded-[16px] border border-line bg-card p-4"><h2 id="a-papers" className="text-[19px]">Papers</h2><PaperList papers={a.papers} /><MoreBox key={a.papers.length} title="Add a paper"><PaperAdd applicationId={id} /></MoreBox></section>
        <MoreBox key={[a.applicant, a.statement, a.parts.join()].join()} title="What goes in the packet"><PacketForm a={a} /></MoreBox>
      </div>
      <Packet a={a} book={got.book} today={today} />
    </FundFrame>
  );
}
export const ApplicationPage = ({ params }: { params: Promise<{ id: string }> }) => <FundGate>{() => <One params={params} />}</FundGate>;
