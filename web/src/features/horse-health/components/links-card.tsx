import { ActionForm } from "@/components/community/action-form";
import { sharingOn } from "@/lib/data/care-share";
import { longDate, ymdIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { Badge } from "@core/ui/badge";
import { endLinkAction } from "../actions/end-link";
import { linksFor, olderLinks, type HealthLink } from "../data/links";
import { healthNumbers, shareHours } from "../data/numbers";
import { healthSwitches } from "../data/switches";
import { amAdult } from "../data/viewer";
import { dayTimeWords } from "../domain/day-time";
import { LinkMaker } from "./link-maker";
import { LinkNotes } from "./link-notes";

const MS = 1000;

/** Under a horse's report: make a link, see who opened each one, read what came back, take one back. */
export async function LinksCard({ animalId, report, emergency }: { animalId: string; report: string; emergency: boolean }) {
  const [on, numbers, choices, tz, adult] = await Promise.all([healthSwitches(), healthNumbers(), shareHours(), getTz(), amAdult()]);
  const [links, older] = await Promise.all([linksFor(animalId, numbers.health_records_shown), olderLinks()]);
  const making = on.links && sharingOn();
  const notes = links.rows.flatMap((l) => l.notes);
  return (
    <section id="links" aria-labelledby="h-links" className="no-print grid scroll-mt-4 gap-5 rounded-[16px] border border-line bg-card p-4 md:p-5">
      <div><h2 id="h-links" className="mb-1 text-[19px]">Share this report</h2>
        <p className="text-muted">A link to a copy of the sections shown now. It opens without an account, so send it only to people you trust. It never shows your other horses, your account, or a record you kept to yourself.</p></div>
      {making ? <LinkMaker horseId={animalId} report={report} choices={choices} usual={numbers.health_share_hours} canWriteBack={adult} emergency={emergency} />
        : <p>Links are switched off right now. You can still print the report or download it.</p>}
      <LinkNotes animalId={animalId} notes={notes.map((n) => ({ ...n, when: dayTimeWords(n.at, tz) }))} />
      {links.state === "error" && <p role="alert">Your links didn&apos;t load. Reload the page to try again.</p>}
      {(links.rows.length > 0 || older.length > 0) && (
        <div className="grid gap-2">
          <h3 className="text-[17px]">Links to this horse</h3>
          <ul className="grid gap-2">
            {links.rows.map((l) => <LinkRow key={l.id} link={l} animalId={animalId} tz={tz} />)}
            {older.map((l) => (
              <li key={l.path} className="flex flex-wrap items-center gap-3 rounded-[12px] border border-line p-3">
                <p className="min-w-0 flex-1">An older link, for any of your horses. Works until {longDate(ymdIn(new Date(l.expiresAt * MS), tz))}.</p>
                <ActionForm action={endLinkAction} submit="Take it back" variant="secondary" hidden={{ path: l.path, horse: animalId }} />
              </li>
            ))}
          </ul>
          <p className="text-[15px] text-muted">Some phones open a link once by themselves to show a preview.</p>
        </div>
      )}
    </section>
  );
}

function LinkRow({ link: l, animalId, tz }: { link: HealthLink; animalId: string; tz: string }) {
  const opened = l.opens.length ? <>{l.opens.length === 1 ? "Opened once, last on" : <>Opened {l.opens.length} times, last on</>} {dayTimeWords(l.opens[0] ?? l.madeAt, tz)}.</> : "Not opened yet.";
  return (
    <li className="flex flex-wrap items-center gap-3 rounded-[12px] border border-line p-3">
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2 font-semibold"><span className="long-text">{l.label || "A link"}</span><Badge tone={l.live ? "ok" : "neutral"}>{l.live ? "Working" : "Ended"}</Badge></p>
        <p className="text-[15px] text-muted">{l.maker ? <>By {l.maker}, made</> : "Made on"} {dayTimeWords(l.madeAt, tz)}. {l.live && <>Works until {dayTimeWords(l.expiresAt, tz)}. </>}{l.files > 0 && <>{l.files} {l.files === 1 ? "photo or paper." : "photos or papers."} </>}{l.notesOpen ? "They can write back." : ""}</p>
        <p className="text-[15px]">{opened}</p>
      </div>
      {l.live && <ActionForm action={endLinkAction} submit={<>Take it back<span className="sr-only">: {l.label || "link"}</span></>} variant="secondary" hidden={{ path: l.path, horse: animalId }} />}
    </li>
  );
}
