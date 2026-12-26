import { readLiveFlag } from "@core/policy/live-flag";
import { liveText } from "@core/policy/live";
import { PrintButton } from "@/components/producer/print-button";
import { longDate } from "@/lib/care-dates";
import { barnView, type Asked } from "../data/barn";
import { fileLinks } from "../data/files";
import { careSheets } from "../data/horse-cards";
import { optionsFor } from "../data/options";
import { pins, sites } from "../data/places";
import { commaKeys } from "../domain/lists";
import { dots } from "../domain/say";
import { BarnFrame } from "./barn-frame";
import { FormButton } from "./form-button";
import { Part, Quiet, Row, Rows } from "./panel";
import { PinRow } from "./pin-row";

async function Sheet({ barn, today, edit }: { barn: string; today: string; edit: boolean }) {
  const [all, list, keys, options, sheets, codes] = await Promise.all([pins(barn), sites(barn), liveText("barn_pin_emergency"), optionsFor(barn, ["pinKinds", "places", "sites"]), careSheets(barn, today), readLiveFlag("barn_codes")]);
  const need = new Set(commaKeys(keys));
  const shown = all.filter((p) => need.has(p.kind_key));
  const photos = await fileLinks(shown.flatMap((p) => p.photo_paths));
  const missing = (options.pinKinds ?? []).filter((k) => need.has(k.value) && !shown.some((p) => p.kind_key === k.value));
  return (
    <div className="grid gap-6">
      <p className="rounded-[16px] border border-error-line bg-error-soft p-4 text-[19px] font-semibold">People first. In an emergency call 911, then give them this address.</p>
      <Part title="Where we are">
        {list.some((s) => s.address || s.lat !== null) ? <Rows label="Addresses">{list.map((s) => <Row key={s.id} title={s.name} more={dots(s.address ?? s.town, s.lat !== null && s.lng !== null && `${s.lat}, ${s.lng}`)} />)}</Rows> : <Quiet>No address yet. Add your location with its address, so people can read it out.</Quiet>}
      </Part>
      <Part title="Shut-offs, ways out and supplies" action={edit && <FormButton form="pin" barn={barn} options={options} label="Mark a spot" icon="pin" />}>
        {shown.length > 0 && <Rows label="Shut-offs, ways out and supplies">{shown.map((p) => <PinRow key={p.id} pin={p} barn={barn} options={options} photos={photos} edit={edit} codes={codes} />)}</Rows>}
        {missing.length > 0 && <p className="text-muted print:hidden">Not marked yet: {missing.map((m) => m.label).join(", ")}.</p>}
      </Part>
      <Part title={`Horses to count: ${sheets.length}`}>
        {sheets.length ? <ul className="grid gap-x-6 gap-y-1 sm:grid-cols-2 lg:grid-cols-3">{sheets.map((s) => <li key={s.id} className="flex items-baseline gap-2"><span aria-hidden="true" className="inline-block h-4 w-4 shrink-0 self-center border border-ink" /><span className="font-semibold">{s.name}</span><span className="text-muted">{s.place ?? "no stall set"}</span></li>)}</ul> : <Quiet>No horses at this barn yet.</Quiet>}
      </Part>
      <p className="text-[15px] text-muted">Printed {longDate(today)}. Print a new one when something moves.</p>
    </div>
  );
}

export async function EmergencyPage({ searchParams }: { searchParams: Asked }) {
  const view = await barnView(searchParams);
  return <BarnFrame view={view} screen="emergency" action={<PrintButton />}>{view.barn && <Sheet barn={view.barn.barn_id} today={view.today} edit={view.can.edit} />}</BarnFrame>;
}
