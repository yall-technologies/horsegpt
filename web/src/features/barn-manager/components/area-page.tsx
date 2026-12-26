import Link from "next/link";
import { readLiveFlag } from "@core/policy/live-flag";
import { liveNumbers } from "@core/policy/live";
import { ButtonLink, EmptyState } from "@core/ui";
import { addDays, longDate } from "@/lib/care-dates";
import { stripRest } from "@/lib/barn-map";
import { listAssignments } from "@/lib/data/barn";
import { barnView, type Asked } from "../data/barn";
import { fileLinks } from "../data/files";
import { barnHorses } from "../data/horses";
import { optionsFor } from "../data/options";
import { areas, barnFiles, pins, sites, type Area, type Point } from "../data/places";
import { openRepairs } from "../data/repairs";
import { inUnitedStates, middleOf } from "../domain/air";
import { labelOf } from "../domain/lists";
import { amount, count, dots } from "../domain/say";
import { AirDraw } from "./air-draw";
import { AirMap } from "./air-map";
import { AreaCameras } from "./area-cameras";
import { BarnFrame } from "./barn-frame";
import { FormButton } from "./form-button";
import { OutlinePicture } from "./outline-picture";
import { Part, Quiet, Row, Rows } from "./panel";
import { PinRow } from "./pin-row";
import { WalkMeasure } from "./walk-measure";

const KEYS = ["areaKinds", "sites", "places", "pinKinds", "tools", "people"] as const;
const GROUND: ReadonlySet<string> = new Set(["pasture", "paddock", "hay_field", "arena"]);

async function History({ barn, area, today }: { barn: string; area: string; today: string }) {
  const [stays, horses, { barn_history_days }] = await Promise.all([listAssignments(barn), barnHorses(barn), liveNumbers(["barn_history_days"])]);
  const since = addDays(today, -barn_history_days);
  const mine = stays.rows.filter((s) => s.placeId === area && (!s.endsOn || s.endsOn >= since));
  const name = new Map(horses.map((h) => [h.id, h.name]));
  if (!mine.length) return <Quiet>No horse has been here yet.</Quiet>;
  return <Rows label="Horses that have been here">{mine.map((s) => <Row key={s.id} title={name.get(s.animalId) ?? "A horse that left"} more={s.endsOn ? `${longDate(s.startsOn)} to ${longDate(s.endsOn)}` : `Here since ${longDate(s.startsOn)}`} />)}</Rows>;
}

function Shape({ area: a, spot, edit }: { area: Area; spot: Point | null; edit: boolean }) {
  const center = middleOf(a.outline) ?? spot;
  const shapes = a.outline ? [{ name: a.name, points: a.outline }] : [];
  // The drawn picture is for paper, and for places the aerial pictures don't reach.
  const pictured = center !== null && inUnitedStates(center.lat, center.lng);
  return (
    <div className="grid gap-4 rounded-[16px] border border-line bg-card p-4">
      {a.outline && <div className={pictured ? "hidden print:block" : undefined}><OutlinePicture points={a.outline} name={a.name} /></div>}
      {edit ? (
        <>
          <AirDraw area={a.id} center={center} shapes={shapes} />
          <h3 className="print:hidden">Or walk it</h3>
          <WalkMeasure area={a.id} />
        </>
      ) : center && <AirMap center={center} shapes={shapes} />}
    </div>
  );
}

async function Body({ barn, area: a, today, edit, me }: { barn: string; area: Area; today: string; edit: boolean; me: string | null }) {
  const [options, allPins, files, repairs, codes, locations] = await Promise.all([optionsFor(barn, KEYS), pins(barn), barnFiles(barn), openRepairs(barn), readLiveFlag("barn_codes"), sites(barn)]);
  const mine = allPins.filter((p) => p.place_id === a.id), papers = files.filter((f) => f.place_id === a.id), broken = repairs.filter((r) => r.place_id === a.id);
  const links = await fileLinks([...mine.flatMap((p) => p.photo_paths), ...papers.map((f) => f.path)]);
  const carry = { place_id: a.id };
  const site = locations.find((s) => s.id === a.site_id);
  const spot = site && site.lat !== null && site.lng !== null ? { lat: Number(site.lat), lng: Number(site.lng) } : null;
  const kind = a.kind_key ?? a.kind;
  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <Part title="About it" action={edit && <FormButton form="area" barn={barn} options={options} values={{ ...a, kind_key: kind }} skip={stripRest(a.notes) === (a.notes ?? "") ? [] : ["notes"]} label="Change" icon="pencil" />}>
        <div className="grid gap-2 rounded-[16px] border border-line bg-card p-4">
          <p>{dots(labelOf(options.areaKinds, kind), a.also_key && `also ${labelOf(options.areaKinds, a.also_key).toLowerCase()}`, a.capacity && `room for ${a.capacity}`)}</p>
          {a.used_as && <p>Right now used as: {labelOf(options.areaKinds, a.used_as)}</p>}
          <p className="text-muted">{dots(options.sites.find((s) => s.value === a.site_id)?.label ?? "At the barn itself", a.acres !== null && `${amount(Number(a.acres))} acres`, a.fence_feet && `${count(a.fence_feet, "foot", "feet")} of fence`, a.bookable && "can be booked")}</p>
          {stripRest(a.notes) && <p className="long-text whitespace-pre-line">{stripRest(a.notes)}</p>}
        </div>
      </Part>
      {(a.outline || (edit && GROUND.has(kind))) && (
        <Part title="Size and shape">
          <Shape area={a} spot={spot} edit={edit} />
        </Part>
      )}
      <Part title="Marked spots" action={edit && <FormButton form="pin" barn={barn} options={options} values={{ place_id: a.id }} label="Mark a spot" icon="pin" />}>
        {mine.length ? <Rows label="Marked spots">{mine.map((p) => <PinRow key={p.id} pin={p} barn={barn} options={options} photos={links} edit={edit} codes={codes} />)}</Rows> : <Quiet>Mark gates, water, breakers and anything people ask about.</Quiet>}
      </Part>
      <Part title="Broken here" action={<FormButton form="repair" barn={barn} options={options} values={{ place_id: a.id }} label="Report something" icon="alert" />}>
        {broken.length ? <Rows label="Broken here">{broken.map((r) => <Row key={r.id} title={<Link href="/barn/repairs">{r.title}</Link>} />)}</Rows> : <Quiet>Nothing is broken here.</Quiet>}
      </Part>
      <Part title="Photos, blueprints and papers" action={edit && <FormButton form="paper" barn={barn} options={options} values={carry} label="Add one" icon="plus" />}>
        {papers.length ? <Rows label="Papers">{papers.map((f) => <Row key={f.id} title={links[f.path] ? <a href={links[f.path]} target="_blank" rel="noreferrer">{f.title}</a> : f.title} side={edit && <FormButton form="paper" barn={barn} options={options} values={f} label="Change" variant="ghost" about={f.title} />} />)}</Rows> : <Quiet>Nothing here yet.</Quiet>}
      </Part>
      <AreaCameras barn={barn} area={a.id} me={me} />
      <Part title="Who has lived here"><History barn={barn} area={a.id} today={today} /></Part>
    </div>
  );
}

export async function AreaPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Asked }) {
  const [{ id }, view] = await Promise.all([params, barnView(searchParams)]);
  const area = view.barn && view.can.team ? (await areas(view.barn.barn_id)).find((a) => a.id === id) : undefined;
  return (
    <BarnFrame view={view} screen="places" title={area?.name ?? "Area"} sub={<Link href="/barn/places">All stalls and pastures</Link>} action={<ButtonLink href="/print/barn-labels" size="sm" icon="qr">Print its label</ButtonLink>}>
      {view.barn && (area ? <Body barn={view.barn.barn_id} area={area} today={view.today} edit={view.can.edit} me={view.me} /> : <EmptyState icon="map" title="That area isn't at this barn" action={{ label: "All stalls and pastures", href: "/barn/places" }} />)}
    </BarnFrame>
  );
}
