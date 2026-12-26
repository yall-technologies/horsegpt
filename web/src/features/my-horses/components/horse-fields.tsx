import { BREED_NAMES } from "@/lib/horse-names";
import { TEXT, YEAR } from "../config/limits";
import { JOBS, SEXES, SPECIES, STATUSES } from "../domain/horse-words";

export type HorseDraft = { species?: string | null; name?: string | null; barn_name?: string | null; breed?: string | null; sex?: string | null; color?: string | null; foal_year?: number | null; foaled_on?: string | null;
  sire?: string | null; dam?: string | null; markings?: string | null; sale_status?: string | null; lives_at_text?: string | null; jobs?: string[] | null };

const box = "input min-h-14 md:min-h-12";
type BoxProps = { id: string; label: string; value?: string | number | null; hint?: string; max?: number; bad?: boolean; type?: "text" | "date"; numeric?: boolean; list?: string; locked?: string[] };

function TextBox({ id, label, value, hint, max = TEXT.name, bad, type = "text", numeric, list, locked }: BoxProps) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}{hint && <span className="font-normal text-muted"> {hint}</span>}{locked?.includes(id) && <span className="font-normal text-muted"> locked</span>}</label>
      <input id={id} name={id} type={type} readOnly={locked?.includes(id)} defaultValue={value ?? ""} maxLength={type === "text" ? max : undefined} inputMode={numeric ? "numeric" : undefined} list={list}
        aria-invalid={bad || undefined} className={box} />
    </div>
  );
}

// Every box a horse has. Add, add from a farm page and edit all show this one list.
export function HorseFields({ horse: h = {}, bad, placeBox = true, colors = [], locked = [] }: { locked?: string[]; horse?: HorseDraft; bad?: string; placeBox?: boolean; colors?: string[] }) {
  return (
    <>
      <TextBox id="name" locked={locked} label="Registered or show name" value={h.name} bad={bad === "name"} hint="or barn name if it has no papers" />
      <TextBox id="barn_name" label="Barn or call name" value={h.barn_name} max={TEXT.barnName} hint="optional" />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextBox id="breed" locked={locked} label="Breed" value={h.breed} max={TEXT.breed} list="breed-names" />
        <datalist id="breed-names">{BREED_NAMES.map((b) => <option key={b} value={b} />)}</datalist>
        <TextBox id="color" locked={locked} label="Color" value={h.color} max={TEXT.color} list="color-names" />
        <datalist id="color-names">{colors.map((c) => <option key={c} value={c} />)}</datalist>
        <div className="field">
          <label htmlFor="species">Kind of animal</label>
          <select id="species" name="species" defaultValue={h.species ?? "horse"} className={box}>{SPECIES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        </div>
        <div className="field">
          <label htmlFor="sex">Sex{locked.includes("sex") && <span className="font-normal text-muted"> locked</span>}</label>
          <select id="sex" name="sex" disabled={locked.includes("sex")} defaultValue={h.sex ?? ""} className={box}>{SEXES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        </div>
        <TextBox id="foal_year" locked={locked} label="Year foaled" value={h.foal_year} max={YEAR.digits} numeric bad={bad === "foal_year"} />
        <TextBox id="foaled_on" locked={locked} label="Exact foaling date" value={h.foaled_on} type="date" hint="if you know it" bad={bad === "foaled_on"} />
        {placeBox && <TextBox id="lives_at_text" label="Where it lives" value={h.lives_at_text} max={TEXT.place} hint="barn or town" />}
        <TextBox id="sire" locked={locked} label="Sire" value={h.sire} />
        <TextBox id="dam" locked={locked} label="Dam" value={h.dam} />
      </div>
      <TextBox id="markings" label="Markings" value={h.markings} max={TEXT.markings} hint="optional" />
      <fieldset className="grid gap-1">
        <legend className="mb-1 font-semibold">What it does <span className="font-normal text-muted">pick any</span></legend>
        <div className="grid grid-cols-2 gap-x-4 sm:grid-cols-3">
          {JOBS.map(([k, l]) => (
            <label key={k} className="flex min-h-12 items-center gap-3"><input type="checkbox" name="jobs" value={k} defaultChecked={h.jobs?.includes(k)} className="h-5 w-5" />{l}</label>
          ))}
        </div>
      </fieldset>
      <div className="field max-w-sm">
        <label htmlFor="sale_status">Status</label>
        <select id="sale_status" name="sale_status" defaultValue={h.sale_status ?? "not_for_sale"} className={box}>{STATUSES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
      </div>
    </>
  );
}
