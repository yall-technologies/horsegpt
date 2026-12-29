import { longDate, shortDate } from "@/lib/care-dates";
import { kindLabel, kindOf } from "@/lib/care-kinds";
import type { CareRecord } from "@/lib/data/care";
import { cogginsGoodUntil } from "@/lib/vaccines";
import { Badge } from "@core/ui/badge";
import { boxLines } from "../domain/find-records";
import { healthNumbers } from "../data/numbers";
import { recordPhotos, type RecordPhoto } from "../data/photos";
import type { Viewer } from "../data/viewer";
import type { HealthLists } from "../domain/lists";
import { RecordMenu } from "./record-menu";
import { RecordPhotos } from "./record-photos";

type Shared = { lists: HealthLists; viewer: Viewer; today: string };

/** The day a paper is good until. A Coggins has one only when its result is a plain negative. */
const goodUntil = (r: CareRecord, months: number) => (r.kind === "coggins" ? cogginsGoodUntil(r.date, r.details.result, r.expiresOn, months) : r.expiresOn);

/** A horse's health records, newest first, each with its photos and what can be done with it. */
export async function RecordList({ records, ...shared }: Shared & { records: CareRecord[] }) {
  const [photos, numbers] = await Promise.all([recordPhotos(records), healthNumbers()]);
  return (
    <ul className="overflow-hidden rounded-[16px] border border-line bg-card">
      {records.map((r) => <RecordRow key={r.id} r={r} photos={photos.get(r.id) ?? []} until={goodUntil(r, numbers.daysheet_coggins_months)} {...shared} />)}
    </ul>
  );
}

function RecordRow({ r, photos, until, lists, viewer, today }: Shared & { r: CareRecord; photos: RecordPhoto[]; until: string | null | undefined }) {
  const d = r.details, kindName = kindLabel(r.kind, lists.kinds), name = r.title || kindName;
  const spots = lists.bodySpots.filter((s) => d.spots?.includes(s.key)).map((s) => s.label);
  const wrote = r.createdBy === viewer.me;
  return (
    <li id={`record-${r.id}`} className="grid scroll-mt-4 gap-1 border-b border-line px-4 py-3 last:border-b-0 target:bg-teal-soft md:grid-cols-[140px_minmax(0,1fr)_auto] md:gap-4">
      <p className="num text-[15px] text-muted">{longDate(r.date)}{d.approx ? " (about)" : ""}</p>
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-2 font-semibold"><span className="long-text">{name}</span>
          {r.title && r.title !== kindName && kindOf(r.kind, lists.kinds) && <Badge>{kindName}</Badge>}{r.onlyMe && <Badge tone="teal">Only you</Badge>}</p>
        <dl className="flex flex-wrap gap-x-4 text-[15px] text-muted">
          {[...boxLines(r), ...(spots.length ? [{ label: "Where", value: spots.join(", ") }] : []), ...(r.cost != null ? [{ label: "Cost", value: `$${r.cost.toFixed(2)}` }] : []),
            ...(r.nextDueOn ? [{ label: "Next due", value: shortDate(r.nextDueOn, today) }] : []), ...(until ? [{ label: "Good until", value: longDate(until) }] : [])]
            .map((l) => <div key={l.label} className="flex min-w-0 gap-1"><dt>{l.label}:</dt><dd className="long-text text-ink">{l.value}</dd></div>)}
        </dl>
        {d.findings && <p className="mt-0.5 whitespace-pre-line text-[15px] long-text">{d.findings}</p>}
        <RecordPhotos photos={photos} name={name} />
      </div>
      <div className="-ml-3 md:ml-0">
        <RecordMenu record={r} kind={kindOf(r.kind, lists.kinds)} spots={lists.bodySpots} canEdit={viewer.canEdit || wrote} addsPhotos={viewer.addsPhotos} canHide={viewer.owns || wrote} name={name} />
      </div>
    </li>
  );
}
