import { ButtonLink } from "@core/ui";
import { addDays, dayTitle, timeIn } from "@/lib/care-dates";
import { barnView, type Asked, type BarnView } from "../data/barn";
import type { Chore } from "../data/chores";
import { fileLinks } from "../data/files";
import { optionsFor } from "../data/options";
import { peopleNames } from "../data/people";
import { whiteboard } from "../data/whiteboard";
import { clock, count, dots } from "../domain/say";
import { BarnFrame } from "./barn-frame";
import { ChoreRow } from "./chore-row";
import { DaySummary } from "./day-summary";
import { FilterLinks } from "./filter-links";
import { Part, Quiet, Row, Rows } from "./panel";
import { SkyLine } from "./sky-line";
import { Warnings } from "./warnings";

const BY = [{ key: "status", label: "By what's left" }, { key: "person", label: "By person" }] as const;
const STATES = [{ key: "todo", label: "To do" }, { key: "doing", label: "Being done" }, { key: "done", label: "Done" }] as const;

/** The chores in columns: by how far along they are, or one column for each person. */
function columns(chores: readonly Chore[], by: string, names: Map<string, string>) {
  if (by !== "person") return STATES.map((s) => ({ key: s.key as string, label: s.label as string, list: chores.filter((c) => c.state === s.key) }));
  const people = [...new Set(chores.flatMap((c) => c.assignees))];
  return [...people.map((id) => ({ key: id, label: names.get(id) ?? "A teammate", list: chores.filter((c) => c.assignees.includes(id)) })), { key: "", label: "Anybody", list: chores.filter((c) => !c.assignees.length) }];
}

async function Board({ barn, view }: { barn: string; view: BarnView & { sp: Record<string, string> } }) {
  const { tz, today, can } = view;
  const by = view.sp.by === "person" ? "person" : "status";
  const [b, names, options] = await Promise.all([whiteboard(barn, today, tz), peopleNames(barn, view.me), optionsFor(barn, ["places", "clients"])]);
  const photos = await fileLinks(b.chores.flatMap((c) => c.reports.map((r) => r.photo_path)));
  const places = new Map(options.places.map((p) => [p.value, p.label]));
  const feeds = b.sheets.flatMap((s) => s.feeds);
  const look = [
    ...b.missed.map((m) => `${m.name} isn't finished: ${m.left} of ${m.total} left.`), ...b.urgent.map((r) => `Fix it now: ${r.title}`),
    ...b.low.map((s) => `Running low: ${s.name}`), ...b.turnout.warnings.map((w) => w.text),
  ];
  return (
    <div className="grid gap-6">
      <SkyLine sky={b.sky} />
      <Warnings title="Look at this first" list={look} />
      {can.manage && <DaySummary barn={barn} day={addDays(today, -1)} tz={tz} manage />}
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[["Horses", b.sheets.length], ["Feedings left", feeds.filter((f) => !f.ticked).length], ["Chores left", b.chores.filter((c) => c.state !== "done").length], ["Groups out now", b.turnout.groups.filter((g) => g.tick?.out_at && !g.tick.in_at).length]].map(([label, n]) => (
          <div key={label} className="rounded-[16px] border border-line bg-card p-4"><dt className="text-[15px] text-muted">{label}</dt><dd className="num text-[28px] font-bold">{n}</dd></div>
        ))}
      </dl>
      <Part title="Horses to watch">
        {b.sheets.some((s) => s.card?.board_note) ? <Rows label="Horses to watch">{b.sheets.filter((s) => s.card?.board_note).map((s) => <Row key={s.id} title={s.name} more={dots(s.place, s.card?.board_note)} />)}</Rows> : <Quiet>No notes on any horse. Add one from a care sheet.</Quiet>}
      </Part>
      <Part title="Who is on today" action={<ButtonLink href="/barn/team?tab=shifts" size="sm">Shifts</ButtonLink>}>
        {b.shifts.length === 0 ? <Quiet>No shifts today.</Quiet> : <Rows label="Shifts today">{b.shifts.map((s) => <Row key={`${s.eventId}${s.start}`} title={s.userIds.map((id) => names.get(id) ?? "A teammate").join(", ") || "Nobody yet"} more={dots(s.title, `${clock(s.start)}${s.end ? ` to ${clock(s.end)}` : ""}`)} />)}</Rows>}
      </Part>
      <Part title="Chores" action={<ButtonLink href="/barn/team?tab=chores" size="sm" icon="plus">Add a chore</ButtonLink>}>
        <FilterLinks label="Sort the chores" items={BY} current={by} href={(k) => `/barn/whiteboard?by=${k}`} />
        {b.chores.length === 0 ? <Quiet>No chores today.</Quiet> : (
          <div className="grid items-start gap-4 lg:grid-cols-3">
            {columns(b.chores, by, names).filter((c) => c.list.length || by === "status").map((c) => (
              <section key={c.key} aria-label={c.label} className="grid gap-2">
                <h3>{c.label} <span className="num font-normal text-muted">{count(c.list.length, "chore")}</span></h3>
                {c.list.length > 0 && <Rows label={c.label}>{c.list.map((x) => <ChoreRow key={`${x.eventId}${x.originalAt}`} chore={x} barn={barn} when={x.allDay ? "" : timeIn(x.occursAt, tz)} names={names} places={places} photos={photos} edit={can.edit} money={can.money} canDo={can.team} options={options} />)}</Rows>}
              </section>
            ))}
          </div>
        )}
      </Part>
    </div>
  );
}

export async function WhiteboardPage({ searchParams }: { searchParams: Asked }) {
  const view = await barnView(searchParams);
  return <BarnFrame view={view} screen="whiteboard" title={view.barn ? `${view.barn.name} today` : undefined} sub={dayTitle(view.today)}>{view.barn && <Board barn={view.barn.barn_id} view={view} />}</BarnFrame>;
}
