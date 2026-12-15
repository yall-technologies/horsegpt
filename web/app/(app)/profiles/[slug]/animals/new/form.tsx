"use client";
import { useActionState } from "react";
import { addAnimal, type PState } from "../../../actions";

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
        {text("barn_name", "Barn name", 60)}
        {text("breed", "Breed", 60)}
        <div className="field">
          <label htmlFor="sex">Sex</label>
          <select id="sex" name="sex" className="input" defaultValue="">
            <option value="">Not listed</option>
            {["mare", "stallion", "gelding", "filly", "colt"].map((x) => <option key={x} value={x}>{x[0].toUpperCase() + x.slice(1)}</option>)}
          </select>
        </div>
        {text("color", "Color", 40)}
        <div className="field">
          <label htmlFor="foal_year">Year foaled</label>
          <input id="foal_year" name="foal_year" inputMode="numeric" pattern="[0-9]{4}" className="input num" aria-invalid={bad("foal_year")} />
        </div>
        {text("sire", "Sire")}
        {text("dam", "Dam")}
      </div>
      <fieldset className="grid gap-2">
        <legend className="label">Who can see this horse?</legend>
        <label className="flex items-center gap-2 min-h-11"><input type="radio" name="visibility" value="members" defaultChecked className="h-5 w-5 accent-teal" /> All HorseGPT members</label>
        <label className="flex items-center gap-2 min-h-11"><input type="radio" name="visibility" value="private" className="h-5 w-5 accent-teal" /> Only me</label>
      </fieldset>
      <button className="btn btn-primary justify-self-start" disabled={pending}>{pending ? "Saving…" : "Add horse"}</button>
    </form>
  );
}
