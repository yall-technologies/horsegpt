import Link from "next/link";
import { Badge, ButtonLink, EmptyState } from "@core/ui";
import { barnView, type Asked } from "../data/barn";
import { careSheets, type Sheet } from "../data/horse-cards";
import { optionsFor } from "../data/options";
import { peopleNames } from "../data/people";
import { labelOf } from "../domain/lists";
import { clock, count, dots } from "../domain/say";
import type { Option } from "../domain/spec";
import { BarnFrame } from "./barn-frame";
import { FilterLinks } from "./filter-links";
import { Row, Rows } from "./panel";
import { TickBox } from "./tick-box";

const link = "text-ink no-underline hover:underline";

function HorseRow({ sheet: s, barn, duties, names, by }: { sheet: Sheet; barn: string; duties: Option[]; names: Map<string, string>; by: string }) {
  const jobs = s.jobs.filter((j) => !by || j.user_id === by);
  return (
    <Row label={s.name} title={<Link href={`/barn/horses/${s.id}`} className={link}>{s.name}</Link>} more={dots(s.place ?? "No stall set", s.card?.turnout_gear)} side={s.card?.board_note && <Badge tone="warn">{s.card.board_note}</Badge>}>
      {jobs.length > 0 && (
        <div className="grid gap-2 md:grid-cols-2">
          {jobs.map((j) => <TickBox key={j.id} what="job" barn={barn} id={j.id} on={j.done} label={labelOf(duties, j.duty_key)} more={dots(j.user_id ? names.get(j.user_id) ?? "A teammate" : "Whoever is on", clock(j.at_time), j.minutes && count(j.minutes, "minute"), j.note)} />)}
        </div>
      )}
    </Row>
  );
}

async function Sheets({ barn, today, by, me, team }: { barn: string; today: string; by: string; me: string | null; team: boolean }) {
  const [sheets, options, names] = await Promise.all([careSheets(barn, today), optionsFor(barn, ["duties"]), peopleNames(barn, me)]);
  if (!sheets.length) return <EmptyState icon="horse" title="No horses at this barn yet" body="Add a horse to a stall and it shows here with its care sheet." action={{ label: "Put a horse in a stall", href: "/barn/places" }} />;
  const busy = [...new Set(sheets.flatMap((s) => s.jobs.flatMap((j) => j.user_id ?? [])))];
  const shown = by ? sheets.filter((s) => s.jobs.some((j) => j.user_id === by)) : sheets;
  return (
    <div className="grid gap-4">
      {team && busy.length > 0 && <FilterLinks label="Whose horses" current={by} items={[{ key: "", label: "Everyone" }, ...busy.map((id) => ({ key: id, label: names.get(id) ?? "A teammate" }))]} href={(k) => (k ? `/barn/horses?by=${k}` : "/barn/horses")} />}
      <Rows label="Horses at this barn">{shown.map((s) => <HorseRow key={s.id} sheet={s} barn={barn} duties={options.duties} names={names} by={by} />)}</Rows>
    </div>
  );
}

export async function HorsesPage({ searchParams }: { searchParams: Asked }) {
  const view = await barnView(searchParams);
  return (
    <BarnFrame view={view} screen="horses" action={view.can.team && <ButtonLink href="/barn/walk" variant="primary" icon="check">Walk the barn</ButtonLink>}>
      {view.barn && <Sheets barn={view.barn.barn_id} today={view.today} by={view.sp.by ?? ""} me={view.me} team={view.can.team} />}
    </BarnFrame>
  );
}
