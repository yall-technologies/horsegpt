import "server-only";
import { createHash } from "node:crypto";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, ButtonLink, EmptyState } from "@core/ui";
import { db } from "@core/data/db";
import { getTz } from "@core/config/tz";
import { getMe } from "@core/supabase/server";
import { longDate, todayIn } from "@/lib/care-dates";
import { PaperPage, SignForm } from "@features/marketplace/server";
import { papers } from "../data/papers";
import { isUuid } from "../domain/form";
import { groupOf, stateOf, type LegalPaper } from "../domain/paper";
import { Failed, PapersFrame } from "./frame";
import { boxClass, Part } from "./part";
import { PaperSheet } from "./paper-sheet";
import { HandSignedForm, OffForm, SendForm } from "./paper-tools";
import { PrintButton } from "./print";

const back = { href: "/deal-papers", label: "All papers" };
const markOf = (p: LegalPaper) => createHash("md5").update(p.body ?? "").digest("hex");

/** One paper. A deal's paper opens on Marketplace's page; one made here opens with its own steps. */
export async function PaperScreen({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const [found, me, tz] = await Promise.all([papers(id), getMe(), getTz()]);
  if (found.state !== "ok") return <PapersFrame title="Paper" back={back}><Failed what="This paper didn't load" /></PapersFrame>;
  const p = found.rows[0];
  if (!p || !me) return <EmptyState icon="search" title="Paper not found" body="Only the people on a paper can open it." action={{ label: "Your papers", href: "/deal-papers" }} />;
  if (!p.made_here) return <PaperPage params={params} />;
  const when = (iso: string) => new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: tz });
  const maker = p.owner_id === me.userId, group = groupOf(p, me.userId), open = p.status !== "signed" && !p.off_at;
  return (
    <PapersFrame title={p.title ?? "Paper"} sub={<Badge tone={p.status === "signed" ? "ok" : "neutral"}>{stateOf(p, me.userId)}</Badge>} back={back}>
      <PaperSheet p={p} when={when} />
      <div className="no-print flex flex-wrap items-center gap-3">
        <PrintButton label="Print this paper" />
        {maker && open && <ButtonLink href={`/deal-papers/${p.id}/edit`} variant="secondary" icon="pencil">Change it</ButtonLink>}
        {maker && !open && p.template_key && <ButtonLink href={`/deal-papers/new/${p.template_key}?from=${p.id}`} variant="secondary">Start a new one from this</ButtonLink>}
      </div>
      {p.status === "signed" && p.ends_on && <p className="no-print"><span>This paper ends on</span> <span>{longDate(p.ends_on)}</span>. <span>A reminder is on your calendar.</span></p>}
      {maker && group === "draft" && <Draft p={p} today={todayIn(tz)} />}
      {group === "you" && <Part id="sign" title="Sign the paper" className="no-print"><div className={boxClass}><SignForm paper={p.id} words={markOf(p)} /></div></Part>}
      {open && group !== "draft" && !maker && <p className="no-print text-muted">To change something, ask the person who sent it. Only they can change the words.</p>}
      {open && (maker || p.counterparty_id === me.userId) && <div className="no-print"><OffForm paper={p.id} sent={Boolean(p.sent_at)} /></div>}
    </PapersFrame>
  );
}

// Nobody else has it yet: finish the blanks, then send it to a member or sign a printed copy.
async function Draft({ p, today }: { p: LegalPaper; today: string }) {
  const { sb } = await db();
  const { data, error } = await sb.rpc("papers_missing", { p_paper: p.id });
  if (error) return <Failed what="The next steps didn't load" />;
  const missing = (data ?? []) as string[];
  if (missing.length) return (
    <Part id="missing" title="Still to fill in" className="no-print">
      <ul className="list-disc pl-5" aria-label="Still to fill in">{missing.map((m) => <li key={m}>{m}</li>)}</ul>
      <p><Link href={`/deal-papers/${p.id}/edit`} className="inline-flex min-h-11 items-center font-semibold text-teal-dark underline underline-offset-4">Finish the paper</Link></p>
    </Part>
  );
  return (
    <div className="no-print grid grid-cols-[minmax(0,1fr)] gap-6">
      <Part id="send" title="Sign it here together" sub="The other person needs a HorseGPT account. You both type your names."><div className={boxClass}><SendForm paper={p.id} words={markOf(p)} /></div></Part>
      <Part id="hand" title="Or sign a printed copy" sub="Print it, sign it by hand, then write down the day. Keep the signed copy."><div className={boxClass}><HandSignedForm paper={p.id} today={today} /></div></Part>
    </div>
  );
}
