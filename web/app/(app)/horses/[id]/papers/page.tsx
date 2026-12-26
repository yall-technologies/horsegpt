import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PaperForm, PaperSheet, PaperStop, STATES } from "@features/stablebook";
import { DnaSection, PaperOlder, loadDnaOrders, loadDnaPrices, loadPapers, openPapers, paperRules } from "@features/stablebook/server";
import { loadTag } from "@features/my-horses/server";
import { BackLink } from "@/components/entities/bits";
import { todayIn } from "@/lib/care-dates";
import { getHorse, getHorseAccess } from "@/lib/data/horses";
import { getLines } from "@/lib/data/page-people";
import { getTz } from "@core/config/tz";
import { siteUrl } from "@core/email/send";
import { EmptyState, PageHeader } from "@core/ui";

export const metadata: Metadata = { title: "HorseGPT papers" };

export default async function PapersPage({ params }: { params: Promise<{ id: string }> }) {
  const ref = decodeURIComponent((await params).id);
  const [access, { horse }] = await Promise.all([getHorseAccess(ref), getHorse(ref)]);
  const id = access.animalId;
  if (!id || !horse) notFound();
  const tag = await loadTag(id);
  const back = `/horses/${encodeURIComponent(ref)}`;
  const top = <div className="grid gap-5" data-noprint><BackLink href={back}>Back to the horse</BackLink><PageHeader title="HorseGPT papers" sub="A sheet about this horse with a code anyone can check." /></div>;
  const frame = "mx-auto grid w-full max-w-[720px] gap-8";
  if (!tag.canManage) return <div className={frame}>{top}{tag.failed ? <p role="alert" className="error-box">This page didn&rsquo;t load. Reload it to try again.</p> : <EmptyState icon="lock" title="You can't make papers for this horse" body="An owner, or someone the owner gave full rights, can make them." />}</div>;
  const tz = await getTz();
  const today = todayIn(tz);
  const [rules, papers, orders, prices, lines, site] = await Promise.all([paperRules(), loadPapers(id), loadDnaOrders(id), loadDnaPrices(), getLines({ kind: "animal", ref }), siteUrl()]);
  const current = rules.on ? papers.rows.find((p) => !p.stopped_at) ?? null : null;
  const view = current ? await openPapers(current.code) : null;
  const owners = lines.state === "error" ? null : lines.rows.filter((l) => l.role === "owner" && l.status === "active").map((l) => l.name).join(" and ");
  return (
    <div className={frame}>
      {top}
      {!rules.on ? <EmptyState icon="lock" title="Papers are switched off" body="No papers are made and no code opens right now." />
        : <>
            {papers.state !== "ok" && <p role="alert" className="error-box">Your papers didn&rsquo;t load. Reload the page before you make new ones.</p>}
            {view === "down" && <p role="alert" className="error-box">We couldn&rsquo;t check whether these papers are still current. Reload before you print.</p>}
            {view && view !== "down" && view.state !== "current" && <p role="status" className="notice" data-noprint><span className="font-semibold">{STATES[view.state].title}</span>. <span>Make new papers before you print.</span></p>}
            {current && <PaperSheet paper={current} photo={access.photoUrl} owners={owners} today={today} words={rules.words} site={site} />}
            <PaperStop paperId={current?.id ?? null} />
            <section aria-labelledby="make-papers" className="grid gap-3"><h2 id="make-papers">{papers.rows.length ? "Make new papers" : "Make papers"}</h2>
              <PaperForm animalId={id} first={horse.regNo ? "held" : "none"} again={papers.rows.length > 0} /></section>
            <PaperOlder papers={papers.rows.filter((p) => p.id !== current?.id)} />
          </>}
      <DnaSection animalId={id} orders={orders} prices={prices} on={rules.orders} parents={Boolean(horse.sire?.trim() && horse.dam?.trim())} pedigree={`${back}/pedigree`} today={today} tz={tz} />
    </div>
  );
}
