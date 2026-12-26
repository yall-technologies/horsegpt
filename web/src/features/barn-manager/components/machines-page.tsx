import { liveNumbers } from "@core/policy/live";
import { Badge, EmptyState, ErrorState, Photo } from "@core/ui";
import { PrintButton } from "@/components/producer/print-button";
import { barnView, type Asked } from "../data/barn";
import { fileLinks } from "../data/files";
import { machines, type Machine } from "../data/machines";
import { optionsFor } from "../data/options";
import { STOCK_FORMS } from "../domain/forms/stock";
import { labelOf } from "../domain/lists";
import { amount, dots } from "../domain/say";
import { serviceDue } from "../domain/service";
import type { Options } from "../domain/spec";
import { BarnFrame } from "./barn-frame";
import { FormButton } from "./form-button";
import { Row, Rows } from "./panel";

const STATES = STOCK_FORMS.tool.fields.find((f) => f.key === "state")?.fixed;
const TONE = { due: "danger", soon: "warn", fine: "ok", none: "neutral" } as const;
const WORDS = { due: "Service due", soon: "Service soon", fine: "Serviced", none: "" } as const;
/** The older gear notes box keeps its extras in square brackets; people only need the words before them. */
const plain = (notes: string | null) => notes?.split("\n[")[0]?.trim() ?? "";

function MachineRow({ m, barn, options, photos, today, warn, edit }: { m: Machine; barn: string; options: Options; photos: Record<string, string>; today: string; warn: number; edit: boolean }) {
  const due = serviceDue(m, today, warn);
  const kind = m.kind_key ?? m.kind;
  return (
    <Row id={m.id} label={m.name} title={m.name}
      more={dots(labelOf(options.toolKinds, kind), options.sites?.find((s) => s.value === m.site_id)?.label, m.serial && `Serial ${m.serial}`, m.meter !== null && `${amount(Number(m.meter))} ${m.meter_unit}`, due.words, plain(m.notes))}
      side={<>{m.state !== "here" && <Badge tone="warn">{labelOf(STATES, m.state)}</Badge>}{due.state !== "none" && <Badge tone={TONE[due.state]}>{WORDS[due.state]}</Badge>}</>}>
      {m.photo_paths.some((p) => photos[p]) && <div className="flex gap-2 overflow-x-auto">{m.photo_paths.map((p) => <Photo key={p} src={photos[p]} alt={`Photo of ${m.name}`} className="h-28 w-28 rounded-[12px] border border-line object-cover" />)}</div>}
      <div className="flex flex-wrap gap-2 print:hidden">
        {edit && <FormButton form="tool" barn={barn} options={options} values={{ ...m, kind_key: kind }} label="Change or log service" aria={`Change ${m.name} or log its service`} />}
        <FormButton form="repair" barn={barn} options={options} values={{ equipment_id: m.id }} label="It's broken" variant="ghost" aria={`${m.name} is broken`} />
      </div>
    </Row>
  );
}

async function Body({ barn, today, edit }: { barn: string; today: string; edit: boolean }) {
  const [list, options, { barn_service_days }] = await Promise.all([machines(barn), optionsFor(barn, ["toolKinds", "sites", "places", "people", "tools"]), liveNumbers(["barn_service_days"])]);
  const photos = await fileLinks(list.rows.flatMap((m) => m.photo_paths));
  if (list.state === "error") return <ErrorState title="The tools didn't load." body="Reload the page to try again." />;
  return (
    <div className="grid gap-4">
      {edit && <div className="print:hidden"><FormButton form="tool" barn={barn} options={options} label="Add a tool or machine" variant="primary" size="md" icon="plus" className="max-md:w-full" /></div>}
      {list.rows.length ? <Rows label="Tools and machines">{list.rows.map((m) => <MachineRow key={m.id} m={m} barn={barn} options={options} photos={photos} today={today} warn={barn_service_days} edit={edit} />)}</Rows>
        : <EmptyState icon="gauge" title="No tools or machines yet" body="Add tractors, trailers and tools with a serial number and a photo. If one is stolen, print this list for the police or your insurance." />}
    </div>
  );
}

export async function MachinesPage({ searchParams }: { searchParams: Asked }) {
  const view = await barnView(searchParams);
  return <BarnFrame view={view} screen="machines" action={<PrintButton />}>{view.barn && <Body barn={view.barn.barn_id} today={view.today} edit={view.can.edit} />}</BarnFrame>;
}
