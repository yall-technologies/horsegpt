import { Field as Box, Select, TextArea, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { FarmPick } from "@/components/land/farm-pick";
import { box } from "@core/forms/show";
import { DrawLand } from "@core/map/draw-land";
import { cornersOf } from "@core/map/shape";
import { MoreBox } from "@core/ui/more-box";
import { saveParcel } from "../actions/save-parcel";
import { FIELD, LAND_USE } from "../config/limits";
import type { Parcel } from "../services/rows";

export function ParcelForm({ p }: { p?: Parcel }) {
  return (
    <ActionForm action={saveParcel} submit="Save land" hidden={p ? { id: p.id } : undefined} className="gap-4">
      <Box label="Name" htmlFor="land-name"><TextInput id="land-name" name="parcel_label" required maxLength={FIELD.name} defaultValue={p?.parcel_label} placeholder="Home place" /></Box>
      <Box label="Used for" htmlFor="land-use"><Select id="land-use" name="land_use" defaultValue={p?.land_use ?? "mixed"}>{Object.entries(LAND_USE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Box>
      <Box label="Acres" htmlFor="land-acres" hint="Leave it blank to use the size of the shape you draw."><TextInput id="land-acres" name="acres" inputMode="decimal" defaultValue={box(p?.acres)} /></Box>
      <div className="grid gap-2"><p className="font-semibold">Draw it on the map</p><DrawLand name="map_json" start={cornersOf(p?.map_json)} label="Map to draw the land on" />
        <p className="hint">This is your own drawing, not a survey.</p></div>
      <FarmPick id="land-farm" value={p?.farm_id} />
      <MoreBox title="County records" keep>
        <div className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Box label="Parcel number" htmlFor="land-number" hint="From the tax bill."><TextInput id="land-number" name="parcel_number" maxLength={FIELD.short} defaultValue={box(p?.parcel_number)} /></Box>
            <Box label="County" htmlFor="land-county"><TextInput id="land-county" name="county" maxLength={FIELD.short} defaultValue={box(p?.county)} /></Box>
            <Box label="State" htmlFor="land-state" hint="Two letters, like TX."><TextInput id="land-state" name="state" maxLength={2} autoCapitalize="characters" defaultValue={box(p?.state)} /></Box>
            <Box label="Address" htmlFor="land-address"><TextInput id="land-address" name="address" maxLength={FIELD.address} defaultValue={box(p?.address)} /></Box>
            <Box label="Owner on record" htmlFor="land-owner"><TextInput id="land-owner" name="owner_name" maxLength={FIELD.line} defaultValue={box(p?.owner_name)} /></Box>
            <Box label="How to reach the owner" htmlFor="land-contact"><TextInput id="land-contact" name="owner_contact" maxLength={FIELD.contact} defaultValue={box(p?.owner_contact)} /></Box>
            <Box label="Where you found the owner" htmlFor="land-source"><TextInput id="land-source" name="owner_source" maxLength={FIELD.line} defaultValue={box(p?.owner_source)} placeholder="County tax office" /></Box>
            <Box label="Day you checked" htmlFor="land-checked"><TextInput id="land-checked" type="date" name="owner_checked_on" defaultValue={box(p?.owner_checked_on)} /></Box>
          </div>
          <Box label="Link to the record" htmlFor="land-link"><TextInput id="land-link" type="url" name="owner_source_url" maxLength={FIELD.url} defaultValue={box(p?.owner_source_url)} placeholder="https://" /></Box>
        </div>
      </MoreBox>
      <Box label="Notes" htmlFor="land-notes" hint="Fences, gates, wells, who has a key."><TextArea id="land-notes" name="notes" maxLength={FIELD.long} defaultValue={box(p?.notes)} /></Box>
      {p && <label className="flex min-h-12 items-center gap-3"><input type="checkbox" name="archived" value="1" defaultChecked={p.status !== "active"} className="h-5 w-5" />Not mine to run any more (keeps its history)</label>}
    </ActionForm>
  );
}
