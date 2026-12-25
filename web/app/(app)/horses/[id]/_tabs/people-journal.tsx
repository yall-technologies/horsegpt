import { type HorseRecord } from "@/lib/data/horses";
import { getLines, getPageState } from "@/lib/data/page-people";
import { fmtDay, todayIn } from "@/lib/care-dates";
import { listCareRecords } from "@/lib/data/care";
import { getTz } from "@core/config/tz";
import { JournalForm } from "@/components/horses/journal-form";
import { peopleBase } from "@/lib/people";
import { PeopleLists } from "@/components/people/people-lists";
import { Flash } from "@/components/people/flash";
import { EmptyState } from "@core/ui";
export async function PeopleTab({ horse, msg, nameParam }: { horse: HorseRecord; msg?: string; nameParam?: string }) {
  const page = { kind: "animal" as const, ref: horse.ref };
  const [lines, st] = await Promise.all([getLines(page), getPageState(page)]);
  const { base, q, back } = peopleBase("animal", horse.ref, nameParam || horse.name);
  const short = horse.callName || horse.name;
  return (
    <section aria-labelledby="people" className="grid max-w-[720px] gap-4">
      <h2 id="people" className="sr-only">People</h2>
      <Flash msg={msg} />
      <PeopleLists lines={lines.rows} state={st.state} load={lines.state} what={short} base={base} q={q} isHorse dispute={{ page: horse.ref, back }} />
    </section>
  );
}

// Journal: dated notes on this horse (care notes), newest first. Owners and editors add them here or in chat.
export async function JournalTab({ animalId, canEdit, name }: { animalId: string | null; canEdit: boolean; name: string }) {
  if (!animalId) return <EmptyState className="mt-6" icon="horse" title="No journal for this horse" body="Add the horse to your horses to keep a journal on it." />;
  const [all, tz] = await Promise.all([listCareRecords({ horseId: animalId, limit: 1000 }), getTz()]);
  // Notes are stored per area ("note_<area>"), so read the horse's records and keep the notes.
  const notes = { failed: all.failed, rows: all.rows.filter((r) => r.kind === "note") };
  return (
    <div className="mt-6 grid gap-6">
      {canEdit && <section aria-labelledby="j-add" className="rounded-[16px] border border-line bg-card p-4"><h2 id="j-add" className="mb-3 text-[19px]">Add to {name}&apos;s journal</h2><JournalForm animalId={animalId} today={todayIn(tz)} /></section>}
      <section aria-labelledby="j-list">
        <h2 id="j-list" className="mb-2">Journal</h2>
        {notes.failed ? <p role="alert" className="error-box">The journal didn&apos;t load. Reload the page to try again.</p>
          : notes.rows.length === 0 ? <p className="text-muted">No notes yet.{canEdit ? " Add one above, or tell the chat, for example \"note that he pulled left at the first barrel\"." : ""}</p>
          : (
            <ul className="grid gap-3" data-testid="journal">
              {notes.rows.map((n) => (
                <li key={n.id} className="rounded-[14px] border border-line px-4 py-3">
                  <p className="text-[14.5px] text-muted">{fmtDay(n.date)}{n.area !== "health" ? ` · ${n.area}` : ""}</p>
                  {n.title && <p className="font-semibold">{n.title}</p>}
                  <p className="long-text whitespace-pre-line">{n.details?.findings ?? ""}</p>
                </li>
              ))}
            </ul>
          )}
      </section>
    </div>
  );
}
