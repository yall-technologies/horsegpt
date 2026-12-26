import Link from "next/link";
import { AddRecordSheet } from "@/components/care/add-record-sheet";
import { longDate, todayIn } from "@/lib/care-dates";
import { kindLabel, kindsForTab } from "@/lib/care-kinds";
import { callName, listCareRecords, type Horse } from "@/lib/data/care";
import { getTz } from "@core/config/tz";
import { cx } from "@core/ui/cx";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { healthLists } from "../data/lists";
import { recordPhotos } from "../data/photos";
import { viewerOf } from "../data/viewer";
import { recordsAt, spotCounts } from "../domain/injuries";
import { BodyDrawing } from "./body-map";
import { HorsePageFrame } from "./horse-page-frame";
import { PhotoCompare } from "./photo-compare";
import { RecordList } from "./record-list";

const MOST = 1000, PAIR = 2;

/** Where on the horse things have happened, the photos over time, and the records behind them. */
export async function InjuriesPage({ horse, spot }: { horse: Horse; spot: string }) {
  const name = callName(horse);
  const [read, lists, viewer, tz] = await Promise.all([listCareRecords({ horseId: horse.id, limit: MOST }), healthLists(), viewerOf(horse.id), getTz()]);
  const today = todayIn(tz), counts = spotCounts(read.rows), at = lists.bodySpots.find((s) => s.key === spot);
  const records = recordsAt(read.rows, at?.key ?? "").filter((r) => at || r.details.spots?.length || r.filePaths?.length);
  const files = await recordPhotos(records);
  const photos = records.flatMap((r) => (files.get(r.id) ?? []).filter((p) => !p.pdf).map((p) => ({ key: p.path, url: p.url, label: `${longDate(r.date)}: ${r.title || kindLabel(r.kind, lists.kinds)}` })));
  const link = (key: string) => `/care/${horse.id}/injuries${key ? `?spot=${key}` : ""}`;
  return (
    <HorsePageFrame animalId={horse.id} name={name} title="Injuries and photos" sub={`Every spot on ${name} a record names, and photos side by side over time.`}
      action={viewer.canEdit ? <AddRecordSheet label="Add an injury" title={`Add an injury for ${name}`} form={{ horses: [{ id: horse.id, name }], kinds: kindsForTab("vet", lists.kinds), area: "health", defaultHorse: horse.id, defaultKind: "injury", today, spots: lists.bodySpots }} /> : undefined}>
      {read.failed ? <ErrorState title="The records didn't load." body="It may be a weak signal. Reload the page to try again." /> : (
        <div className="grid gap-8 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
          <section aria-labelledby="h-map" className="grid content-start gap-3">
            <h2 id="h-map">Where</h2>
            <div aria-hidden="true" className="rounded-[16px] border border-line bg-card p-3"><BodyDrawing spots={lists.bodySpots} marks={counts} /></div>
            {counts.size > 0 && (
              <ul className="flex flex-wrap gap-2">
                {[{ key: "", label: "All" }, ...lists.bodySpots.filter((s) => counts.has(s.key))].map((s) => (
                  <li key={s.key}><Link href={link(s.key)} aria-current={(at?.key ?? "") === s.key ? "true" : undefined}
                    className={cx("inline-flex min-h-12 items-center gap-2 rounded-[12px] border-[1.5px] px-4 font-semibold no-underline", (at?.key ?? "") === s.key ? "border-ink bg-ink text-white hover:text-white" : "border-line bg-card text-ink hover:bg-soft")}>
                    {s.label}{s.key && <span className="num">{counts.get(s.key)}</span>}</Link></li>
                ))}
              </ul>
            )}
          </section>
          <div className="grid min-w-0 content-start gap-8">
            {photos.length >= PAIR && <section aria-labelledby="h-compare" className="grid gap-3"><h2 id="h-compare">Side by side</h2><PhotoCompare key={spot} photos={photos} /></section>}
            <section aria-labelledby="h-at" className="grid gap-3">
              <h2 id="h-at">{at ? `Records for ${at.label.toLowerCase()}` : "Records with a spot or a photo"}</h2>
              {records.length ? <RecordList records={records} lists={lists} viewer={viewer} today={today} />
                : <EmptyState icon="horse" title={`Nothing marked on ${name}`} body="Add an injury and tap where it is, or open any record, tap Change, then Photos." />}
            </section>
          </div>
        </div>
      )}
    </HorsePageFrame>
  );
}
