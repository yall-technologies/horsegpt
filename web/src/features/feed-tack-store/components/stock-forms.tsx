"use client";
import { useActionState, useState } from "react";
import { Field, FormNote, Select, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { box, dollarBox } from "@core/forms/show";
import { Button } from "@core/ui";
import { keepTyped } from "@core/ui/keep-typed";
import { saveItem } from "../actions/save-item";
import { savePlace } from "../actions/save-place";
import { changeStock } from "../actions/stock";
import { FIELD } from "../config/limits";
import type { Item, Place } from "../domain/types";

const JOBS = { in: "It came in", count: "I counted it", move: "I moved it" } as const;
type Job = keyof typeof JOBS;
/** A delivery, a new count or a move, for one size. With no other places there is nothing to move to. */
export function StockChange({ variant, title, places }: { variant: string; title: string; places: Pick<Place, "id" | "name">[] }) {
  const [job, setJob] = useState<Job>("in");
  const [result, run, busy] = useActionState(changeStock, null);
  const spots = <><option value="">Main store</option>{places.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</>;
  return (
    <form action={run} onSubmit={keepTyped(run)} className="grid gap-3">
      <input type="hidden" name="variant" value={variant} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="What happened" htmlFor={`job-${variant}`}><Select id={`job-${variant}`} name="job" value={job} onChange={(e) => setJob(e.target.value as Job)}>{(Object.keys(JOBS) as Job[]).filter((k) => k !== "move" || places.length > 0).map((k) => <option key={k} value={k}>{JOBS[k]}</option>)}</Select></Field>
        <Field label={job === "count" ? "How many are there" : "How many"} htmlFor={`qty-${variant}`}><TextInput id={`qty-${variant}`} name="qty" required inputMode="numeric" autoComplete="off" /></Field>
        {places.length > 0 && <Field label={job === "move" ? "From" : "Where"} htmlFor={`place-${variant}`}><Select id={`place-${variant}`} name="place">{spots}</Select></Field>}
        {job === "move" && <Field label="To" htmlFor={`to-${variant}`}><Select id={`to-${variant}`} name="to" defaultValue={places[0]?.id}>{spots}</Select></Field>}
      </div>
      <div><Button type="submit" variant="primary" disabled={busy} aria-label={`Save the stock of ${title}`}>{busy ? "Saving…" : "Save"}</Button></div>
      <FormNote result={result} />
    </form>
  );
}
export function ItemForm({ product, item }: { product: string; item?: Item }) {
  return (
    <ActionForm action={saveItem} submit="Save" hidden={{ product }} className="gap-3">
      <label className="flex min-h-12 items-center gap-3"><input type="checkbox" name="taxable" value="1" defaultChecked={item?.taxable ?? true} className="h-5 w-5 accent-teal" />Charge sales tax on this</label>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Who you buy it from" htmlFor={`vendor-${product}`}><TextInput id={`vendor-${product}`} name="vendor" maxLength={FIELD.line} defaultValue={box(item?.vendor)} /></Field>
        <Field label="What it costs you" htmlFor={`cost-${product}`}><TextInput id={`cost-${product}`} name="cost" inputMode="decimal" defaultValue={dollarBox(item?.cost_cents)} /></Field>
        <Field label="Low at" htmlFor={`low-${product}`}><TextInput id={`low-${product}`} name="low_at" inputMode="numeric" defaultValue={box(item?.low_at)} /></Field>
      </div>
      <p className="text-[15px] text-muted">Only you see these.</p>
    </ActionForm>
  );
}
export function PlaceForm({ shop, place }: { shop: string; place?: Pick<Place, "id" | "name"> }) {
  const at = place?.id ?? "new";
  return (
    <ActionForm action={savePlace} submit="Save place" hidden={{ shop, ...(place ? { place: place.id } : {}) }} className="gap-3">
      <Field label="Name of the place" htmlFor={`spot-${at}`} hint={place ? undefined : "Like Hay barn or North store."}><TextInput id={`spot-${at}`} name="name" required maxLength={FIELD.name} defaultValue={place?.name} /></Field>
      {place && <label className="flex min-h-12 items-center gap-3"><input type="checkbox" name="gone" value="1" className="h-5 w-5 accent-teal" />Close this place. Its stock counts as at the main store.</label>}
    </ActionForm>
  );
}
