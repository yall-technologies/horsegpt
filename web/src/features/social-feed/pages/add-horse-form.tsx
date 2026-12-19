"use client";
import { CAP_COLOR, CAP_WORD } from "../config/caps";
import { useActionState } from "react";
import { addAnimal, type PState } from "./actions";

export function AnimalForm({ slug }: { slug: string }) {
  const [s, action, pending] = useActionState<PState, FormData>(addAnimal, {});
  const bad = (f: string) => s.field === f || undefined;
  const text = (id: string, label: string, max = 120) => (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} name={id} className="input" maxLength={max} aria-invalid={bad(id)} />
    </div>
  );
  return (
    <form action={action} className="grid gap-4 max-w-xl" noValidate>
      <input type="hidden" name="slug" value={slug} />
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      {text("name", "Registered or show name")}
      <div className="grid gap-4 sm:grid-cols-2">
        {text("barn_name", "Barn name", CAP_WORD)}
        {text("breed", "Breed", CAP_WORD)}
        <div className="field">
          <label htmlFor="sex">Sex</label>
          <select id="sex" name="sex" className="input" defaultValue="">
            <option value="">Not listed</option>
            {["mare", "stallion", "gelding", "filly", "colt"].map((x) => <option key={x} value={x}>{(x[0] ?? "").toUpperCase() + x.slice(1)}</option>)}
          </select>
        </div>
        {text("color", "Color", CAP_COLOR)}
        <div className="field">
          <label htmlFor="foal_year">Year foaled</label>
          <input id="foal_year" name="foal_year" inputMode="numeric" pattern="[0-9]{4}" className="input num" aria-invalid={bad("foal_year")} />
        </div>
        {text("sire", "Sire")}
        {text("dam", "Dam")}
      </div>
      <fieldset className="grid gap-2">
        <legend className="label">Who can see this horse?</legend>
        <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-[14px] border-[1.5px] border-line bg-card px-4 has-[:checked]:border-ink has-[:checked]:bg-soft"><input type="radio" name="visibility" value="members" defaultChecked  /> All HorseGPT members</label>
        <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-[14px] border-[1.5px] border-line bg-card px-4 has-[:checked]:border-ink has-[:checked]:bg-soft"><input type="radio" name="visibility" value="private"  /> Only me</label>
      </fieldset>
      <button className="btn btn-primary justify-self-start" disabled={pending}>{pending ? "Saving…" : "Add horse"}</button>
    </form>
  );
}
