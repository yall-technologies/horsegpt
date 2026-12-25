"use client";
import { BREED_NAMES } from "@/lib/horse-names";
import { useActionState } from "react";
import { updateHorse, type EditState } from "@/app/(app)/horses/actions";
import { Button, ButtonLink } from "@core/ui";

type Values = { id: string; name: string; barn_name: string | null; breed: string | null; sex: string | null; color: string | null;
  foal_year: number | null; sire: string | null; dam: string | null; markings: string | null; sale_status?: string | null };
const SEXES = [["", "Not set"], ["mare", "Mare"], ["gelding", "Gelding"], ["stallion", "Stallion"], ["filly", "Filly"], ["colt", "Colt"], ["unknown", "Don't know"]];

const STATUSES = [["not_for_sale", "Mine, not for sale"], ["for_sale", "For sale"], ["for_lease", "For lease"], ["sold", "Sold (past horse)"], ["leased", "Leased out"]];

export function HorseEditForm({ back, values }: { back: string; values: Values }) {
  const [s, action, pending] = useActionState<EditState, FormData>(updateHorse, {});
  const { id: horseId, ...opened } = values;
  // After "not saved", the boxes keep what was typed.
  const v = { ...values, ...s.typed };
  const box = "input min-h-14 md:min-h-12";
  const text = (id: keyof Values, label: string, opt?: { max?: number; hint?: string; mode?: "numeric"; list?: string }) => (
    <div className="field">
      <label htmlFor={id}>{label}{opt?.hint && <span className="font-normal text-muted"> {opt.hint}</span>}</label>
      <input id={id} name={id} defaultValue={v[id] == null ? "" : String(v[id])} maxLength={opt?.max ?? 120} inputMode={opt?.mode} list={opt?.list} className={box} />
    </div>
  );
  return (
    <form key={s.turn ?? 0} action={action} className="grid gap-4" noValidate data-testid="horse-edit-form">
      <input type="hidden" name="animal" value={horseId} />
      <input type="hidden" name="was" value={JSON.stringify(s.was ?? opened)} />
      <input type="hidden" name="back" value={back} />
      {s.saved && <p role="status" className="notice">Saved. <a href={back} className="font-semibold underline">Back to the horse</a></p>}
      {text("name", "Registered name")}
      {text("barn_name", "Barn or call name", { max: 60, hint: "optional" })}
      <div className="grid gap-4 sm:grid-cols-2">
        {text("breed", "Breed", { max: 60, list: "breed-names" })}
        {/* 2.98: pick the one spelling we use; any other breed is still allowed and tidied on save. */}
        <datalist id="breed-names">{BREED_NAMES.map((b) => <option key={b} value={b} />)}</datalist>
        {text("color", "Color", { max: 40 })}
        <div className="field">
          <label htmlFor="sex">Sex</label>
          <select id="sex" name="sex" defaultValue={v.sex ?? ""} className={box}>
            {SEXES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </div>
        {text("foal_year", "Year foaled", { max: 4, mode: "numeric" })}
        {text("sire", "Sire")}
        {text("dam", "Dam")}
      </div>
      {text("markings", "Markings", { max: 300, hint: "optional" })}
      {/* 2.26 / 2.27: past and sold horses stay in your records (moved to "Past and sold" on Horses), and you can invite the buyer. */}
      <div className="field max-w-sm">
        <label htmlFor="sale_status">Status</label>
        <select id="sale_status" name="sale_status" defaultValue={v.sale_status ?? "not_for_sale"} className={box}>
          {STATUSES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </div>
      {/* Next to the button, where the eyes and the thumb already are. */}
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      <div className="grid gap-2 sm:flex">
        <Button type="submit" variant="primary" disabled={pending} className="w-full sm:w-auto">{pending ? "Saving…" : "Save changes"}</Button>
        <ButtonLink href={back} variant="secondary" className="w-full sm:w-auto">Back to the horse</ButtonLink>
      </div>
    </form>
  );
}
