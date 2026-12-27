import { Field as Box, Select, TextArea, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { FarmPick } from "@/components/land/farm-pick";
import { box } from "@core/forms/show";
import { DrawLand } from "@core/map/draw-land";
import { cornersOf } from "@core/map/shape";
import { saveField } from "../actions/save-field";
import { FIELD, FIELD_USE } from "../config/limits";
import { loadLand } from "../services/load-land";
import type { Field } from "../services/rows";

export async function FieldForm({ f, restDays }: { f?: Field; restDays: number }) {
  const land = await loadLand();
  return (
    <ActionForm action={saveField} submit="Save field" hidden={f ? { id: f.id } : undefined} className="gap-4">
      <Box label="Name" htmlFor="field-name"><TextInput id="field-name" name="name" required maxLength={FIELD.name} defaultValue={f?.name} placeholder="North pasture" /></Box>
      <Box label="Used for" htmlFor="field-use"><Select id="field-use" name="field_use" defaultValue={f?.field_use ?? "both"}>{Object.entries(FIELD_USE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Box>
      <Box label="Acres" htmlFor="field-acres" hint="Leave it blank to use the size of the shape you draw."><TextInput id="field-acres" name="acres" inputMode="decimal" defaultValue={box(f?.acres)} /></Box>
      <div className="grid gap-2"><p className="font-semibold">Draw it on the map</p><DrawLand name="map_json" start={cornersOf(f?.map_json)} label="Map to draw the field on" /></div>
      <Box label="What grows there" htmlFor="field-crop"><TextInput id="field-crop" name="crop" maxLength={FIELD.name} defaultValue={box(f?.crop)} placeholder="Coastal bermuda" /></Box>
      <Box label="Days to rest after grazing" htmlFor="field-rest" hint={`Blank uses ${restDays} days.`}><TextInput id="field-rest" name="rest_days" inputMode="numeric" defaultValue={box(f?.rest_days)} /></Box>
      {land.length > 0 && <Box label="Which land it is on" htmlFor="field-land"><Select id="field-land" name="parcel_id" defaultValue={f?.parcel_id ?? ""}><option value="">None picked</option>{land.map((l) => <option key={l.id} value={l.id}>{l.parcel_label}</option>)}</Select></Box>}
      <FarmPick id="field-farm" value={f?.farm_id} />
      <Box label="Notes" htmlFor="field-notes"><TextArea id="field-notes" name="notes" maxLength={FIELD.long} defaultValue={box(f?.notes)} /></Box>
      {f && <label className="flex min-h-12 items-center gap-3"><input type="checkbox" name="retired" value="1" defaultChecked={f.status === "retired"} className="h-5 w-5" />Not in use any more (keeps its history)</label>}
    </ActionForm>
  );
}
