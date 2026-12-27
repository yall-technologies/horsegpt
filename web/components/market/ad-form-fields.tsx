import { Field, Select, TextInput } from "@/components/care/fields";
import { BREEDS, DETAIL_FIELDS, DISCIPLINES, SEXES, type Kind } from "@/lib/market/core";
import type { AdValues } from "./ad-form-core";

type Errs = Record<string, string>;

export function HorseFields({ v, err, yearNow, breeds, disciplines }: { v: AdValues; err: Errs; yearNow: number; breeds?: string[]; disciplines?: string[] }) {
  // Admin's lists, with the built-in ones when there are none. What an ad already has stays ticked.
  const breedList = breeds?.length ? breeds : [...BREEDS];
  const picks = [...new Set([...(disciplines?.length ? disciplines : DISCIPLINES), ...v.disciplines])];
  return (
    <>
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Breed" htmlFor="ad-breed">
              <TextInput id="ad-breed" name="breed" list="breeds" defaultValue={v.breed} maxLength={40} />
              <datalist id="breeds">{breedList.map((b) => <option key={b} value={b} />)}</datalist>
            </Field>
            <Field label="Sex" htmlFor="ad-sex">
              <Select id="ad-sex" name="sex" defaultValue={v.sex.toLowerCase()}>
                <option value="">Pick one</option>{SEXES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </Select>
            </Field>
            <Field label="Color" htmlFor="ad-color"><TextInput id="ad-color" name="color" defaultValue={v.color} maxLength={30} /></Field>
            <Field label="Year foaled" htmlFor="ad-foal_year">
              <TextInput id="ad-foal_year" name="foal_year" inputMode="numeric" defaultValue={v.foal_year} placeholder={String(yearNow - 8)} aria-invalid={Boolean(err.foal_year)} aria-describedby={err.foal_year ? "ad-fy-err" : undefined} />
              {err.foal_year && <p id="ad-fy-err" className="font-semibold text-error">{err.foal_year}</p>}
            </Field>
            <Field label="Height in hands (optional)" htmlFor="ad-height">
              <TextInput id="ad-height" name="height" inputMode="decimal" defaultValue={v.height} placeholder="14.3" aria-invalid={Boolean(err.height)} aria-describedby={err.height ? "ad-h-err" : undefined} />
              {err.height && <p id="ad-h-err" className="font-semibold text-error">{err.height}</p>}
            </Field>
            <div className="hidden md:block" />
            <Field label="Sire" htmlFor="ad-sire"><TextInput id="ad-sire" name="sire" defaultValue={v.sire} maxLength={80} /></Field>
            <Field label="Dam" htmlFor="ad-dam"><TextInput id="ad-dam" name="dam" defaultValue={v.dam} maxLength={80} /></Field>
          </div>
          <fieldset className="grid gap-2">
            <legend className="mb-1 font-semibold">Disciplines</legend>
            <div className="flex flex-wrap gap-2">
              {picks.map((d) => (
                <label key={d} className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border-[1.5px] border-line bg-card px-4 text-[15px] font-medium has-[:checked]:border-teal has-[:checked]:bg-teal-soft has-[:focus-visible]:outline has-[:focus-visible]:outline-2">
                  <input type="checkbox" name="disciplines" value={d} defaultChecked={v.disciplines.includes(d)} className="h-4 w-4 accent-[var(--color-teal)]" />{d}
                </label>
              ))}
            </div>
          </fieldset>
    </>
  );
}

export function DetailFields({ kind, v }: { kind: Kind; v: AdValues }) {
  return (
    <>
        {(DETAIL_FIELDS[kind] ?? []).length > 0 && (
          <div className="grid gap-4 md:grid-cols-2">
            {(DETAIL_FIELDS[kind] ?? []).map((d) => {
              const fid = `ad-d-${d.key}`;
              const cur = v.details[d.key];
              return (
                <Field key={d.key} label={d.label} htmlFor={fid} hint={d.hint}>
                  {d.type === "select" ? (
                    <Select id={fid} name={`d_${d.key}`} defaultValue={String(cur ?? "")}><option value="">Pick one</option>{d.options!.map((o) => <option key={o} value={o}>{o}</option>)}</Select>
                  ) : d.type === "yesno" ? (
                    <Select id={fid} name={`d_${d.key}`} defaultValue={cur === true ? "yes" : cur === false ? "no" : ""}><option value="">Pick one</option><option value="yes">Yes</option><option value="no">No</option></Select>
                  ) : (
                    <TextInput id={fid} name={`d_${d.key}`} defaultValue={cur == null ? "" : String(cur)} inputMode={d.type === "number" ? "decimal" : undefined} maxLength={d.max ?? 120} aria-describedby={d.hint ? `${fid}-hint` : undefined} />
                  )}
                </Field>
              );
            })}
          </div>
        )}
    </>
  );
}
