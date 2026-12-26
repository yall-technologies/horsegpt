import { Badge, EmptyState, ErrorState, Photo } from "@core/ui";
import { longDate } from "@/lib/care-dates";
import { barnView, type Asked } from "../data/barn";
import { fileLinks } from "../data/files";
import { optionsFor } from "../data/options";
import { allRepairs, openRepairs, type Repair } from "../data/repairs";
import { PRIORITIES, REPAIR_STATES } from "../domain/forms/work";
import { labelOf } from "../domain/lists";
import { dollars, dots } from "../domain/say";
import type { Option, Options } from "../domain/spec";
import { BarnFrame } from "./barn-frame";
import { FilterLinks } from "./filter-links";
import { FormButton } from "./form-button";
import { Row, Rows } from "./panel";

const KEYS = ["places", "tools", "people"] as const;
const URGENT = 1;
const find = (list: Option[] | undefined, id: string | null) => list?.find((o) => o.value === id)?.label;

function RepairRow({ repair: r, barn, options, photos, today, edit }: { repair: Repair; barn: string; options: Options; photos: Record<string, string>; today: string; edit: boolean }) {
  const late = r.state !== "done" && r.due_on && r.due_on < today;
  return (
    <Row label={r.title} title={r.title} more={dots(find(options.places, r.place_id), find(options.tools, r.equipment_id), find(options.people, r.user_id) ?? r.outside_pro, r.due_on && r.state !== "done" && `by ${longDate(r.due_on)}`, r.done_at && `fixed ${longDate(r.done_at.slice(0, "2026-01-01".length))}`, r.cost_cents !== null && dollars(Number(r.cost_cents)))}
      side={r.state === "done" ? <Badge tone="ok">Fixed</Badge> : <><Badge tone={r.priority === URGENT ? "danger" : "neutral"}>{labelOf(PRIORITIES, String(r.priority))}</Badge>{late && <Badge tone="warn">Late</Badge>}</>}>
      {r.details && <p className="long-text whitespace-pre-line">{r.details}</p>}
      {r.state !== "open" && r.state !== "done" && <p className="text-[15px]">{labelOf(REPAIR_STATES, r.state)}</p>}
      {r.photo_paths.some((x) => photos[x]) && <div className="flex gap-2 overflow-x-auto">{r.photo_paths.map((x) => <Photo key={x} src={photos[x]} alt={`Photo of ${r.title}`} className="h-28 w-28 rounded-[12px] border border-line object-cover" />)}</div>}
      {r.state !== "done" && (
        <div className="flex flex-wrap gap-2">
          <FormButton form="repairDone" barn={barn} carry={{ repair: r.id }} values={{ on: today, cents: r.cost_cents }} label="It's fixed" variant="primary" icon="check" aria={`Fixed: ${r.title}`} />
          <FormButton form="repair" barn={barn} options={options} values={{ ...r, priority: String(r.priority) }} label="Change" variant="ghost" aria={`Change ${r.title}`} canDrop={edit} />
        </div>
      )}
    </Row>
  );
}

async function Body({ barn, today, done, edit }: { barn: string; today: string; done: boolean; edit: boolean }) {
  const [all, open, options] = await Promise.all([allRepairs(barn), openRepairs(barn), optionsFor(barn, KEYS)]);
  const list = done ? all.rows.filter((r) => r.state === "done") : open;
  const photos = await fileLinks(list.flatMap((r) => r.photo_paths));
  if (all.state === "error") return <ErrorState title="The repairs didn't load." body="Reload the page to try again." />;
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <FormButton form="repair" barn={barn} options={options} label="Report something broken" variant="primary" size="md" icon="plus" className="max-md:w-full" />
        <FilterLinks label="Which repairs" current={done ? "done" : ""} items={[{ key: "", label: "To fix" }, { key: "done", label: "Fixed" }]} href={(k) => (k ? "/barn/repairs?show=done" : "/barn/repairs")} />
      </div>
      {list.length ? <Rows label="Repairs">{list.map((r) => <RepairRow key={r.id} repair={r} barn={barn} options={options} photos={photos} today={today} edit={edit} />)}</Rows>
        : <EmptyState icon="check" title={done ? "Nothing has been fixed yet" : "Nothing is broken"} body={done ? undefined : "When something breaks, take a photo and put it here. Everybody on the team sees it."} />}
    </div>
  );
}

export async function RepairsPage({ searchParams }: { searchParams: Asked }) {
  const view = await barnView(searchParams);
  return <BarnFrame view={view} screen="repairs">{view.barn && <Body barn={view.barn.barn_id} today={view.today} done={view.sp.show === "done"} edit={view.can.edit} />}</BarnFrame>;
}
