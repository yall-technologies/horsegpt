"use client";
import Link from "next/link";
import { useActionState, useId, useState } from "react";
import { saveBlanketAction, type ActionResult } from "@/app/(app)/tools/blankets/actions";
import { Field, FormNote, Select, TextInput } from "@/components/care/fields";
import { Badge, Button } from "@core/ui";
import { blanketSize, levelOfFill, type OwnBlanket } from "@/lib/blanket";
import { HorseOptions } from "@/components/horses/horse-options";

type Horse = { id: string; name: string };
const LEVEL_WORD = { sheet: "Sheet", light: "Light", medium: "Medium", heavy: "Heavy", none: "" } as const;

function BlanketForm({ b, horses, onDone }: { b: OwnBlanket | null; horses: Horse[]; onDone: () => void }) {
  const id = useId();
  const [r, run, pending] = useActionState(async (p: ActionResult | null, f: FormData) => { const x = await saveBlanketAction(p, f); if (x.ok) onDone(); return x; }, null);
  return (
    <form action={run} className="grid gap-3 rounded-[12px] border border-line bg-side p-3">
      <input type="hidden" name="id" value={b?.id ?? ""} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name" htmlFor={`${id}-n`}><TextInput id={`${id}-n`} name="name" defaultValue={b?.name ?? ""} maxLength={120} placeholder="Medium turnout, blue" required /></Field>
        <Field label="Fill (grams)" htmlFor={`${id}-f`} hint="0 for a sheet. On the tag or the brand's page: 100 is light, 150 to 225 medium, 250 to 400 heavy."><TextInput id={`${id}-f`} name="fill" type="number" inputMode="numeric" min={0} max={1000} defaultValue={b?.fillG ?? ""} required /></Field>
        <Field label="Size (inches)" htmlFor={`${id}-s`}><TextInput id={`${id}-s`} name="size" type="number" inputMode="numeric" min={40} max={95} defaultValue={b?.sizeIn ?? ""} placeholder="78" /></Field>
        <Field label="Belongs to" htmlFor={`${id}-h`}><Select id={`${id}-h`} name="horse" defaultValue={b?.horseId ?? ""}><option value="">Any horse</option><HorseOptions horses={horses} /></Select></Field>
      </div>
      <label className="flex min-h-12 items-center gap-3"><input type="checkbox" name="waterproof" className="h-5 w-5" defaultChecked={b?.waterproof ?? false} />Waterproof (a turnout blanket)</label>
      <FormNote result={r} />
      <Button type="submit" variant="primary" icon="check" disabled={pending} className="justify-self-start max-md:w-full">{pending ? "Saving..." : b ? "Save changes" : "Add blanket"}</Button>
    </form>
  );
}

/** Your blankets with their fill and waterproof, so the advice can say which one to use. */
export function BlanketLocker({ blankets, horses }: { blankets: OwnBlanket[]; horses: Horse[] }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <section aria-label="Your blankets" className="grid gap-3 rounded-[16px] border border-line bg-card p-4 md:p-6">
      <h2 className="text-[19px]">Your blankets</h2>
      <p className="text-[15.5px] text-muted">Tell it how much fill each one has and whether it is waterproof, and the plan says which of yours to put on. They are the same items as on the <Link href="/barn/tack">tack page</Link>.</p>
      {blankets.length === 0 && <p className="text-muted">No blankets saved yet.</p>}
      <ul className="grid gap-2">
        {blankets.map((b) => (
          <li key={b.id} className="grid gap-2">
            <div className="flex flex-wrap items-center gap-2 rounded-[12px] border border-line bg-side p-3">
              <span className="min-w-0 flex-1"><span className="font-semibold">{b.name}</span><br />
                <span className="text-[15px] text-muted">{b.fillG == null ? "Fill not set" : `${b.fillG} g, ${LEVEL_WORD[levelOfFill(b.fillG)].toLowerCase()}`}{b.sizeIn ? `, size ${b.sizeIn}` : ""}{b.horseId ? ` · ${horses.find((h) => h.id === b.horseId)?.name ?? ""}` : ""}</span></span>
              {b.waterproof && <Badge tone="teal">Waterproof</Badge>}
              <Button size="sm" onClick={() => setOpen(open === b.id ? null : b.id)}>{open === b.id ? "Close" : "Change"}</Button>
            </div>
            {open === b.id && <BlanketForm b={b} horses={horses} onDone={() => setOpen(null)} />}
          </li>
        ))}
      </ul>
      {open === "new" ? <BlanketForm b={null} horses={horses} onDone={() => setOpen(null)} /> : <Button icon="plus" onClick={() => setOpen("new")} className="justify-self-start max-md:w-full">Add a blanket</Button>}
    </section>
  );
}

/** Blanket size from the tape: how to measure, then the size in inches. */
export function BlanketSizer() {
  const id = useId();
  const [v, setV] = useState("");
  const [unit, setUnit] = useState<"in" | "cm">("in");
  const r = v.trim() === "" ? null : blanketSize(Number(v), unit);
  return (
    <section id="size" aria-label="Blanket size" className="grid gap-3 rounded-[16px] border border-line bg-card p-4 md:p-6">
      <h2 className="text-[19px]">What size blanket?</h2>
      <ol className="list-decimal pl-6 text-[15.5px]">
        <li>Stand the horse square on level ground with its head up.</li>
        <li>Have a helper hold the end of a soft tape at the center of the chest.</li>
        <li>Run the tape along the side, over the widest part of the shoulder, level and snug.</li>
        <li>Stop at the center of the tail, where the buttock meets the tail.</li>
        <li>Read the number in inches. That is the horse&apos;s size.</li>
      </ol>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Tape reading" htmlFor={`${id}-v`}><TextInput id={`${id}-v`} type="number" inputMode="decimal" step="any" value={v} onChange={(e) => setV(e.target.value)} placeholder={unit === "in" ? "78" : "198"} /></Field>
        <Field label="Unit" htmlFor={`${id}-u`}><Select id={`${id}-u`} value={unit} onChange={(e) => setUnit(e.target.value as "in" | "cm")}><option value="in">Inches</option><option value="cm">Centimeters</option></Select></Field>
      </div>
      {r && (r.ok
        ? <p className="rounded-[12px] border border-line bg-side p-3 text-[18px] font-bold" aria-live="polite" data-testid="blanket-size">Size {r.sizeIn} (measured {r.measureIn} inches)</p>
        : <p role="alert" className="rounded-[12px] border border-error-line bg-error-soft p-3">{r.error}</p>)}
      <p className="text-[15px] text-muted">If your measurement falls between two sizes, choose the smaller. Brands run large or small, so check the brand&apos;s own size chart and the reviews before you buy.</p>
    </section>
  );
}
