import { Field as Box, Select, TextArea, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { FarmPick } from "@/components/land/farm-pick";
import { box } from "@core/forms/show";
import { PickSpot } from "@core/map/pick-spot";
import { MoreBox } from "@core/ui/more-box";
import { saveDevice } from "../actions/save-device";
import { FIELD, HOLDS, KIND, STATE, STATES, SUPPLIED, type KindKey } from "../config/limits";
import type { Choices } from "../services/load-choices";
import type { Device, Named } from "../services/rows";

const lowHint = (kind: KindKey, r?: { fenceVolts: number; tankLowPct: number }) => (!r ? undefined : kind === "fence" ? `Blank uses ${r.fenceVolts.toLocaleString("en-US")} volts.` : HOLDS.includes(kind) ? `Blank uses ${r.tankLowPct}% of what it holds.` : undefined);
const Pick = ({ id, name, label, none, list, value }: { id: string; name: string; label: string; none: string; list: Named[]; value?: string | null }) => (list.length === 0 && !value ? null : (
  <Box label={label} htmlFor={id}><Select id={id} name={name} defaultValue={value ?? ""}><option value="">{none}</option>{list.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select></Box>
));
function Levels({ kind, d, rules }: { kind: KindKey; d?: Device; rules?: { fenceVolts: number; tankLowPct: number } }) {
  return (
    <div className="grid items-start gap-4 sm:grid-cols-2">
      <Box label="Measured in" htmlFor="dev-unit"><TextInput id="dev-unit" name="unit" maxLength={FIELD.unit} defaultValue={d ? box(d.unit) : KIND[kind].unit} /></Box>
      {HOLDS.includes(kind) && <Box label="How much it holds" htmlFor="dev-holds"><TextInput id="dev-holds" name="holds" inputMode="decimal" defaultValue={box(d?.holds)} /></Box>}
      <Box label="Tell me at or under" htmlFor="dev-low" hint={lowHint(kind, rules)}><TextInput id="dev-low" name="low_at" defaultValue={box(d?.low_at)} /></Box>
      <Box label="Tell me at or over" htmlFor="dev-high"><TextInput id="dev-high" name="high_at" defaultValue={box(d?.high_at)} /></Box>
    </div>
  );
}
/** `rules` is passed for a new device only: a blank low level then gets the usual one. */
export function DeviceForm({ kind, d, choices, rules }: { kind: KindKey; d?: Device; choices: Choices; rules?: { fenceVolts: number; tankLowPct: number } }) {
  const { by, label } = KIND[kind];
  return (
    <ActionForm action={saveDevice} submit="Save" hidden={{ kind, ...(d && { id: d.id }) }} className="gap-4">
      <Box label="Name" htmlFor="dev-name"><TextInput id="dev-name" name="name" required maxLength={FIELD.name} defaultValue={d?.name} placeholder={label} /></Box>
      {by === "number" && <Levels kind={kind} d={d} rules={rules} />}
      {(by === "gate" || by === "power") && <Box label="It should be" htmlFor="dev-wanted" hint="You're told when it's the other way.">
        <Select id="dev-wanted" name="state_wanted" defaultValue={d ? d.state_wanted ?? "" : STATES[by]?.[0]}>{STATES[by]?.map((s) => <option key={s} value={s}>{STATE[s]}</option>)}<option value="">Either way is fine</option></Select></Box>}
      <Box label={choices.tells ? "Tell me after this many hours with no reading" : "Mark it quiet after this many hours with no reading"} htmlFor="dev-quiet" hint={choices.tells ? "Leave it blank to never be told." : "It shows when you open RanchWatch. Leave it blank to never mark it."}><TextInput id="dev-quiet" name="quiet_hours" inputMode="numeric" defaultValue={box(d?.quiet_hours)} /></Box>
      <FarmPick id="dev-farm" value={d?.farm_id} />
      <MoreBox title="Where it is" keep>
        <div className="grid gap-4"><PickSpot start={d && d.lat !== null && d.lng !== null ? [Number(d.lng), Number(d.lat)] : null} near={choices.near} label="Map to pick where it is" />
          <Pick id="dev-land" name="parcel_id" label="On which land" none="None picked" list={choices.land} value={d?.parcel_id} /></div>
      </MoreBox>
      <Pick id="dev-camera" name="camera_id" label="A camera that shows it" none="No camera" list={choices.cameras} value={d?.camera_id} />
      {SUPPLIED.includes(kind) && <div className="grid items-start gap-4 sm:grid-cols-2">
        <Box label="Who fills or fixes it" htmlFor="dev-supplier"><TextInput id="dev-supplier" name="supplier" maxLength={FIELD.supplier} defaultValue={box(d?.supplier)} /></Box>
        <Box label="Their phone" htmlFor="dev-phone"><TextInput id="dev-phone" name="supplier_phone" type="tel" maxLength={FIELD.phone} defaultValue={box(d?.supplier_phone)} /></Box>
      </div>}
      <Box label="Notes" htmlFor="dev-notes"><TextArea id="dev-notes" name="notes" maxLength={FIELD.note} defaultValue={box(d?.notes)} /></Box>
      {d && <label className="flex min-h-12 items-center gap-3"><input type="checkbox" name="retired" value="1" defaultChecked={d.status !== "active"} className="h-5 w-5" />Not watched any more (keeps its readings)</label>}
    </ActionForm>
  );
}
