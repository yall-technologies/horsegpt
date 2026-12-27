import type { Metadata } from "next";
import { Field as Box, Select, TextArea, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { FarmPick } from "@/components/land/farm-pick";
import { dueWords, shortDate } from "@/lib/care-dates";
import { box, facts } from "@core/forms/show";
import { AppSwitch } from "@core/ui/app-switch";
import { EmptyState } from "@core/ui/empty-state";
import { PageHeader } from "@core/ui/page-header";
import { SureForm } from "@core/ui/sure-form";
import { removeHayRow } from "../actions/remove";
import { runTurn } from "../actions/run-turn";
import { saveReading } from "../actions/save-reading";
import { saveWater } from "../actions/save-water";
import { FIELD, LIST, WATER_KIND } from "../config/limits";
import type { FieldName } from "../services/field-names";
import { loadWater } from "../services/load-water";
import type { Water, WaterLog } from "../services/rows";
import { HayTabs } from "./hay-tabs";
import { MoreBox } from "@core/ui/more-box";

export const waterMetadata: Metadata = { title: "Water" };

function WaterForm({ w, fields }: { w?: Water; fields: FieldName[] }) {
  const k = w?.id ?? "new";
  return (
    <ActionForm action={saveWater} submit="Save water" hidden={w ? { id: w.id } : undefined} className="gap-4">
      <Box label="Name" htmlFor={`w-name-${k}`}><TextInput id={`w-name-${k}`} name="name" required maxLength={FIELD.name} defaultValue={w?.name} placeholder="East ditch" /></Box>
      <div className="grid gap-4 sm:grid-cols-2">
        <Box label="Kind" htmlFor={`w-kind-${k}`}><Select id={`w-kind-${k}`} name="kind" defaultValue={w?.kind ?? "well"}>{Object.entries(WATER_KIND).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</Select></Box>
        <Box label="Field it waters" htmlFor={`w-field-${k}`}><Select id={`w-field-${k}`} name="field_id" defaultValue={w?.field_id ?? ""}><option value="">Not picked</option>{fields.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</Select></Box>
        <Box label="Next turn" htmlFor={`w-next-${k}`} hint="Shows in Today that day."><TextInput id={`w-next-${k}`} type="date" name="next_turn_on" defaultValue={box(w?.next_turn_on)} /></Box>
        <Box label="Days between turns" htmlFor={`w-every-${k}`}><TextInput id={`w-every-${k}`} name="turn_every_days" inputMode="numeric" defaultValue={box(w?.turn_every_days)} /></Box>
        <Box label="Hours a turn" htmlFor={`w-hours-${k}`}><TextInput id={`w-hours-${k}`} name="turn_hours" inputMode="decimal" defaultValue={box(w?.turn_hours)} /></Box>
        <Box label="Water right number" htmlFor={`w-right-${k}`}><TextInput id={`w-right-${k}`} name="right_number" maxLength={FIELD.short} defaultValue={box(w?.right_number)} /></Box>
        <Box label="Meter reads in" htmlFor={`w-unit-${k}`}><TextInput id={`w-unit-${k}`} name="reading_unit" maxLength={FIELD.unit} defaultValue={box(w?.reading_unit)} placeholder="gallons, acre-feet" /></Box>
      </div>
      <FarmPick id={`w-farm-${k}`} value={w?.farm_id} />
      <Box label="Notes" htmlFor={`w-notes-${k}`}><TextArea id={`w-notes-${k}`} name="notes" maxLength={FIELD.note} defaultValue={box(w?.notes)} /></Box>
    </ActionForm>
  );
}
function One({ w, logs, fields, today }: { w: Water & { mayEdit: boolean }; logs: WaterLog[]; fields: FieldName[]; today: string }) {
  return (
    <li className="grid gap-2 rounded-[14px] border border-line bg-card px-4 py-3">
      <p className="text-[17px] font-semibold long-text">{w.name}</p>
      <p className="text-[15px] text-muted long-text">{facts(WATER_KIND[w.kind as keyof typeof WATER_KIND], fields.find((f) => f.id === w.field_id)?.name, w.right_number && `Right ${w.right_number}`, w.turn_every_days && `Every ${w.turn_every_days} days`)}</p>
      {w.next_turn_on && <p>Next turn: {dueWords(w.next_turn_on, today)}</p>}
      {w.mayEdit && <><MoreBox title="A turn was run">
        <ActionForm action={runTurn} hidden={{ id: w.id }} submit="Save turn">
          <Box label="Day" htmlFor={`t-on-${w.id}`}><TextInput id={`t-on-${w.id}`} type="date" name="on" defaultValue={today} /></Box>
          <Box label="Hours" htmlFor={`t-h-${w.id}`} hint={w.turn_hours ? `Blank uses ${w.turn_hours}.` : undefined}><TextInput id={`t-h-${w.id}`} name="hours" inputMode="decimal" /></Box>
        </ActionForm>
      </MoreBox>
      <MoreBox title="Add a meter reading">
        <ActionForm action={saveReading} hidden={{ id: w.id }} submit="Save reading">
          <Box label={w.reading_unit ? `Reading in ${w.reading_unit}` : "Reading"} htmlFor={`r-${w.id}`}><TextInput id={`r-${w.id}`} name="reading" inputMode="decimal" required /></Box>
          <Box label="Day" htmlFor={`r-on-${w.id}`}><TextInput id={`r-on-${w.id}`} type="date" name="on" defaultValue={today} /></Box>
        </ActionForm>
      </MoreBox></>}
      {logs.length > 0 && (
        <MoreBox title="Log" count={logs.length}>
          <ul className="grid gap-2">{logs.slice(0, LIST.logs).map((g) => (
            <li key={g.id} className="flex flex-wrap items-center gap-3"><span>{shortDate(g.on_date, today)}: {facts(g.reading !== null && `${Number(g.reading).toLocaleString("en-US")} ${w.reading_unit ?? ""}`.trim(), g.hours !== null && `${g.hours} hours`, g.notes) || "Turn run"}</span>
              {w.mayEdit && <SureForm action={removeHayRow} hidden={{ id: g.id, what: "log" }} label="Remove" sure="Tap again to remove" />}</li>
          ))}</ul>
        </MoreBox>
      )}
      {w.mayEdit && <MoreBox title="Change this water"><div className="grid gap-4"><WaterForm w={w} fields={fields} /><SureForm action={removeHayRow} hidden={{ id: w.id, what: "water" }} label="Delete this water and its log" sure="Tap again to delete it all" /></div></MoreBox>}
    </li>
  );
}
async function Body() {
  const { waters, logs, failed, fields, today } = await loadWater();
  return (
    <div className="mx-auto grid max-w-3xl gap-5">
      <div className="min-w-0"><PageHeader title="Water" sub="Wells, ditches, ponds and pivots, with their turns and meter readings." /><HayTabs current="water" /></div>
      {failed && <p role="alert" className="error-box">Your water didn&apos;t load. Reload to try again.</p>}
      <MoreBox title="Add water"><WaterForm fields={fields} /></MoreBox>
      {!failed && waters.length === 0 && <EmptyState icon="calendar" title="No water yet" body="Add a well or a ditch. Give it a turn and it shows in Today when it's due." />}
      <ul className="grid gap-3">{waters.map((w) => <One key={w.id} w={w} logs={logs.filter((g) => g.water_id === w.id)} fields={fields} today={today} />)}</ul>
    </div>
  );
}
export const WaterPage = () => <AppSwitch on="app_hayfield" name="HayField">{Body}</AppSwitch>;
