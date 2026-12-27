import { Field as Box, Select, TextArea, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { FarmPick } from "@/components/land/farm-pick";
import { box } from "@core/forms/show";
import { saveHay } from "../actions/save-hay";
import { BALE, FIELD, LOT_STATUS } from "../config/limits";
import type { FieldName } from "../services/field-names";
import type { HayLot } from "../services/rows";

const LAB = [["protein_pct", "Protein %"], ["adf_pct", "ADF %"], ["ndf_pct", "NDF %"], ["sugar_starch_pct", "Sugar and starch %"], ["feed_value", "Relative feed value"]] as const;
export function HayForm({ l, fields }: { l?: HayLot; fields: FieldName[] }) {
  const k = l?.id ?? "new";
  return (
    <ActionForm action={saveHay} submit="Save hay" hidden={l ? { id: l.id } : undefined} className="gap-4">
      <Box label="Name" htmlFor={`hay-name-${k}`}><TextInput id={`hay-name-${k}`} name="lot_label" required maxLength={FIELD.name} defaultValue={l?.lot_label} placeholder="North field, first cutting" /></Box>
      <div className="grid gap-4 sm:grid-cols-2">
        <Box label="Where it stands" htmlFor={`hay-status-${k}`}><Select id={`hay-status-${k}`} name="status" defaultValue={l?.status ?? "stored"}>{Object.entries(LOT_STATUS).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</Select></Box>
        <Box label="Field" htmlFor={`hay-field-${k}`}><Select id={`hay-field-${k}`} name="field_id" defaultValue={l?.field_id ?? ""}><option value="">Bought, or not picked</option>{fields.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</Select></Box>
        <Box label="Cutting number" htmlFor={`hay-cutting-${k}`}><TextInput id={`hay-cutting-${k}`} name="cutting_no" inputMode="numeric" defaultValue={box(l?.cutting_no)} /></Box>
        <Box label="Bale kind" htmlFor={`hay-kind-${k}`}><Select id={`hay-kind-${k}`} name="bale_kind" defaultValue={l?.bale_kind ?? ""}><option value="">Not picked</option>{Object.entries(BALE).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</Select></Box>
        <Box label="Day cut" htmlFor={`hay-cut-${k}`}><TextInput id={`hay-cut-${k}`} type="date" name="cut_on" defaultValue={box(l?.cut_on)} /></Box>
        <Box label="Day baled" htmlFor={`hay-baled-${k}`}><TextInput id={`hay-baled-${k}`} type="date" name="baled_on" defaultValue={box(l?.baled_on)} /></Box>
        <Box label="Bales" htmlFor={`hay-bales-${k}`}><TextInput id={`hay-bales-${k}`} name="bales" inputMode="numeric" defaultValue={box(l?.bales)} /></Box>
        <Box label="Pounds a bale" htmlFor={`hay-lb-${k}`}><TextInput id={`hay-lb-${k}`} name="bale_lb" inputMode="decimal" defaultValue={box(l?.bale_lb)} /></Box>
        <Box label="Tons" htmlFor={`hay-tons-${k}`} hint="Blank works it out from the bales."><TextInput id={`hay-tons-${k}`} name="tons" inputMode="decimal" defaultValue={box(l?.tons)} /></Box>
        <Box label="Moisture % when baled" htmlFor={`hay-wet-${k}`}><TextInput id={`hay-wet-${k}`} name="moisture_pct" inputMode="decimal" defaultValue={box(l?.moisture_pct)} /></Box>
        <Box label="Where it's kept" htmlFor={`hay-at-${k}`}><TextInput id={`hay-at-${k}`} name="stored_at" maxLength={FIELD.title} defaultValue={box(l?.stored_at)} placeholder="Big barn, east side" /></Box>
      </div>
      <fieldset className="grid gap-4 sm:grid-cols-2"><legend className="mb-2 font-semibold">Lab test</legend>
        <Box label="Day tested" htmlFor={`hay-test-${k}`}><TextInput id={`hay-test-${k}`} type="date" name="test_on" defaultValue={box(l?.test_on)} /></Box>
        <Box label="Lab" htmlFor={`hay-lab-${k}`}><TextInput id={`hay-lab-${k}`} name="test_lab" maxLength={FIELD.name} defaultValue={box(l?.test_lab)} /></Box>
        {LAB.map(([name, label]) => <Box key={name} label={label} htmlFor={`hay-${name}-${k}`}><TextInput id={`hay-${name}-${k}`} name={name} inputMode="decimal" defaultValue={box(l?.[name])} /></Box>)}
      </fieldset>
      <FarmPick id={`hay-farm-${k}`} value={l?.farm_id} />
      <Box label="Notes" htmlFor={`hay-notes-${k}`}><TextArea id={`hay-notes-${k}`} name="notes" maxLength={FIELD.long} defaultValue={box(l?.notes)} /></Box>
    </ActionForm>
  );
}
