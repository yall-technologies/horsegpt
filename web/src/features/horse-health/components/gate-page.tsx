import Image from "next/image";
import Link from "next/link";
import { longDate, todayIn } from "@/lib/care-dates";
import { callName, type Horse } from "@/lib/data/care";
import { signedLinks } from "@features/uploads-documents/server";
import { getTz } from "@core/config/tz";
import { ErrorState } from "@core/ui/error-state";
import { healthNumbers } from "../data/numbers";
import { papersFor } from "../data/papers";
import { paperPicture } from "../data/paper-picture";
import { checkPapers } from "../domain/papers";
import { KeepReady } from "./keep-ready";
import { PaperLines } from "./paper-lines";

const WIDE = 1200, TALL = 1600;

/** One horse's papers, big enough to hand over at a gate. Everything it needs is in the page, so it opens with no signal. */
export async function GatePage({ horse }: { horse: Horse }) {
  const [tz, numbers, read] = await Promise.all([getTz(), healthNumbers(), papersFor([horse.id])]);
  const today = todayIn(tz), mine = read.byHorse.get(horse.id) ?? {}, coggins = mine.coggins;
  const [picture, links] = coggins ? await Promise.all([paperPicture(coggins.filePaths), signedLinks(coggins.filePaths)]) : [null, {} as Record<string, string>];
  const paper = coggins?.filePaths.map((p) => links[p]).find(Boolean);
  const facts = [["Registered name", horse.name], ["Color", horse.color], ["Sex", horse.sex], ["Year foaled", horse.foalYear], ["Lab", coggins?.lab], ["Number on the paper", coggins?.number], ["Result", coggins?.result]].filter(([, v]) => v);
  return (
    <div className="mx-auto grid max-w-2xl gap-5">
      <p className="print:hidden"><Link href="/health/papers">All papers</Link></p>
      <h1 className="text-[34px] leading-tight long-text">{callName(horse)}</h1>
      {read.failed ? <ErrorState title="The papers didn't load." body="Don't go by this page. Check your signal and reload it." /> : (
        <>
          <section aria-label="Papers today" className="rounded-[16px] border border-line bg-card p-4 text-[18px]"><PaperLines lines={checkPapers(mine, { on: today, from: null, to: [] }, [], numbers)} /></section>
          <dl className="grid gap-2 rounded-[16px] border border-line bg-card p-4">{facts.map(([k, v]) => <div key={k} className="grid grid-cols-[150px_minmax(0,1fr)] gap-3"><dt className="text-muted">{k}</dt><dd className="font-semibold long-text">{v}</dd></div>)}</dl>
          {picture ? <Image src={picture} alt={`${callName(horse)}'s Coggins paper`} width={WIDE} height={TALL} unoptimized className="h-auto w-full rounded-[12px] border border-line" />
            : paper ? <p><a href={paper} target="_blank" rel="noopener noreferrer">Open the paper</a>. It needs signal, so keep a copy on your phone too.</p>
            : <p>There&apos;s no picture of the paper. <Link href={`/health/coggins?horse=${horse.id}`}>Scan it</Link> so it&apos;s here at the gate.</p>}
          <p className="text-[15px] text-muted">As of {longDate(today)}, when this page was last opened with signal.</p>
          <div className="print:hidden"><KeepReady pages={[`/health/papers/${horse.id}`]} label="Keep on this phone" /></div>
        </>
      )}
    </div>
  );
}
