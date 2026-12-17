"use client";
import { useActionState, useId, useRef, useState } from "react";
import { addHealthAction, addStockAction, addUseAction, editStockAction, statusAction, type FormResult } from "@/app/(app)/stock/actions";
import { Button } from "@/components/ui/button";
import { Field, FormNote, Select, TextArea, TextInput } from "@/components/care/fields";
import { STOCK_KINDS, STOCK_SEXES, STOCK_STATUSES, STOCK_USES } from "@/lib/stock-use";
import type { Stock } from "@/lib/data/stock";

const OFFLINE: FormResult = { ok: false, message: "No signal, or the server didn't answer. Nothing was saved: try again." };
const isRedirect = (e: unknown) => Boolean(e && typeof e === "object" && "digest" in e && String((e as { digest?: string }).digest).startsWith("NEXT_REDIRECT"));
function useSafe(fn: (p: FormResult, f: FormData) => Promise<FormResult>, after?: (r: FormResult) => void) {
  return useActionState<FormResult, FormData>(async (p, f) => {
    let r: FormResult;
    try { r = await fn(p, f); } catch (e) { if (isRedirect(e)) throw e; r = OFFLINE; }
    after?.(r);
    return r;
  }, null);
}

/** Add or edit one animal. */
export function StockForm({ stock }: { stock?: Stock }) {
  const [result, action, pending] = useSafe(stock ? editStockAction : addStockAction);
  const id = useId();
  const [kind, setKind] = useState(stock?.kind ?? "cattle");
  return (
    <form action={action} className="grid gap-4">
      {stock && <input type="hidden" name="id" value={stock.id} />}
      <div className="grid gap-4 md:grid-cols-3">
        <Field label="Tag or ear tag" htmlFor={`${id}-tag`}><TextInput id={`${id}-tag`} name="tag" required maxLength={30} defaultValue={stock?.tag} autoComplete="off" /></Field>
        <Field label="Kind" htmlFor={`${id}-kind`}>
          <Select id={`${id}-kind`} name="kind" value={kind} onChange={(e) => setKind(e.target.value)}>{STOCK_KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
        </Field>
        {kind === "other" && (
          <Field label="What kind of animal?" htmlFor={`${id}-ko`} hint="Type anything: llama, emu, barn cat.">
            <TextInput id={`${id}-ko`} name="kindOther" required maxLength={60} defaultValue={stock?.kind_other ?? ""} autoComplete="off" aria-describedby={`${id}-ko-hint`} />
          </Field>
        )}
        <Field label="Used for" htmlFor={`${id}-use`}>
          <Select id={`${id}-use`} name="useFor" defaultValue={stock?.use_for ?? ""}><option value="">Not set</option>{STOCK_USES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
        </Field>
        <Field label="Sex" htmlFor={`${id}-sex`}>
          <Select id={`${id}-sex`} name="sex" defaultValue={stock?.sex ?? ""}><option value="">Not set</option>{STOCK_SEXES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
        </Field>
        <Field label="Born (month)" htmlFor={`${id}-born`} hint="Close is fine. Shows its age.">
          <TextInput id={`${id}-born`} name="born" type="month" defaultValue={stock?.born_on?.slice(0, 7) ?? ""} aria-describedby={`${id}-born-hint`} />
        </Field>
        <Field label="Color" htmlFor={`${id}-color`}><TextInput id={`${id}-color`} name="color" maxLength={40} defaultValue={stock?.color ?? ""} autoComplete="off" /></Field>
        <Field label="Weight (lb)" htmlFor={`${id}-w`}><TextInput id={`${id}-w`} name="weight" inputMode="numeric" maxLength={5} defaultValue={stock?.weight_lb ?? ""} /></Field>
        <Field label="Most runs a day" htmlFor={`${id}-max`} hint="You get a rest warning past this.">
          <TextInput id={`${id}-max`} name="maxRuns" type="number" min={1} max={100} defaultValue={stock?.max_runs_per_day ?? 8} aria-describedby={`${id}-max-hint`} />
        </Field>
        <div className="field self-end">
          <label className="flex min-h-12 items-center gap-3 font-semibold"><input type="checkbox" name="forSale" defaultChecked={stock?.for_sale} className="h-6 w-6 accent-teal" />For sale</label>
        </div>
      </div>
      <Field label="Notes" htmlFor={`${id}-notes`}><TextArea id={`${id}-notes`} name="notes" maxLength={2000} defaultValue={stock?.notes ?? ""} /></Field>
      <div><Button type="submit" variant="primary" icon="check" disabled={pending}>{pending ? "Saving…" : stock ? "Save changes" : "Add animal"}</Button></div>
      <FormNote result={result} />
    </form>
  );
}

/** Log runs or a day of use. The list and warnings update without a page reload. */
export function UseForm({ stockId, today }: { stockId: string; today: string }) {
  const ref = useRef<HTMLFormElement>(null);
  const [result, action, pending] = useSafe(addUseAction, (r) => { if (r?.ok) ref.current?.reset(); });
  const id = useId();
  return (
    <form ref={ref} action={action} className="grid gap-3">
      <input type="hidden" name="id" value={stockId} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-[1fr_8rem_2fr]">
        <Field label="Day" htmlFor={`${id}-day`}><TextInput id={`${id}-day`} name="day" type="date" required defaultValue={today} max={today} /></Field>
        <Field label="Runs" htmlFor={`${id}-runs`}><TextInput id={`${id}-runs`} name="runs" type="number" min={1} max={200} required defaultValue={1} inputMode="numeric" /></Field>
        <Field label="What (optional)" htmlFor={`${id}-what`} className="col-span-2 md:col-span-1"><TextInput id={`${id}-what`} name="what" maxLength={80} placeholder="Practice, jackpot, sorting" autoComplete="off" /></Field>
      </div>
      <div><Button type="submit" variant="primary" icon="plus" disabled={pending}>{pending ? "Saving…" : "Log use"}</Button></div>
      <FormNote result={result} />
    </form>
  );
}

export function HealthForm({ stockId, today }: { stockId: string; today: string }) {
  const ref = useRef<HTMLFormElement>(null);
  const [result, action, pending] = useSafe(addHealthAction, (r) => { if (r?.ok) ref.current?.reset(); });
  const id = useId();
  return (
    <form ref={ref} action={action} className="grid gap-3">
      <input type="hidden" name="id" value={stockId} />
      <div className="grid gap-3 md:grid-cols-[12rem_1fr]">
        <Field label="Date" htmlFor={`${id}-day`}><TextInput id={`${id}-day`} name="day" type="date" required defaultValue={today} max={today} /></Field>
        <Field label="Note" htmlFor={`${id}-note`}><TextInput id={`${id}-note`} name="note" required maxLength={2000} placeholder="Wormed, pinkeye treated, horns wrapped…" autoComplete="off" /></Field>
      </div>
      <div><Button type="submit" icon="plus" disabled={pending}>{pending ? "Saving…" : "Add health note"}</Button></div>
      <FormNote result={result} />
    </form>
  );
}

export function StatusForm({ stock, today }: { stock: Stock; today: string }) {
  const [result, action, pending] = useSafe(statusAction);
  const id = useId();
  return (
    <form action={action} className="grid gap-3">
      <input type="hidden" name="id" value={stock.id} />
      <div className="grid grid-cols-2 gap-3">
        <Field label="Status" htmlFor={`${id}-s`}>
          <Select id={`${id}-s`} name="status" defaultValue={stock.status}>{STOCK_STATUSES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
        </Field>
        <Field label="Since" htmlFor={`${id}-on`}><TextInput id={`${id}-on`} name="on" type="date" defaultValue={stock.status_on ?? today} max={today} /></Field>
      </div>
      <div><Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save status"}</Button></div>
      <FormNote result={result} />
    </form>
  );
}
