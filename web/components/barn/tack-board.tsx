"use client";
import { useMemo, useRef, useState, useTransition } from "react";
import { deleteGearAction, lendAction, markAction, photoAction, removePhotoAction, repairAction, returnedAction, saveGearAction, type Result } from "@/app/(app)/barn/tack/actions";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { Badge, Button, EmptyState } from "@/components/ui";
import { longDate } from "@/lib/care-dates";
import { GEAR_KINDS, GEAR_LABEL, type Gear } from "@/lib/data/gear-shared";
import { CONDITIONS, conditionWords, daysSince, insuranceTotal, isVehicle, lentLate, repairCost } from "@/lib/tack-extra";
import { FormDialog, Note } from "./kit";

type Horse = { id: string; name: string };
const money = (n: number) => `$${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
const ago = (n: number | null) => (n == null ? null : n === 0 ? "today" : n === 1 ? "yesterday" : `${n} days ago`);

type Mode = { kind: "edit"; g: Gear | null } | { kind: "lend"; g: Gear } | { kind: "repair"; g: Gear } | null;

/** Tack, blankets, trailer, truck and tools: photos, size, horse, value, condition, cleaned and checked, repairs, lent out, truck and trailer dates. */
export function TackBoard({ items, horses, today, photos }: { items: Gear[]; horses: Horse[]; today: string; photos: Record<string, string> }) {
  const [note, setNote] = useState<Result | null>(null);
  const [mode, setMode] = useState<Mode>(null);
  const [kind, setKind] = useState("");
  const [horse, setHorse] = useState("");
  const [pending, start] = useTransition();
  const names = new Map(horses.map((h) => [h.id, h.name]));
  const shown = items.filter((g) => (!kind || g.kind === kind) && (!horse || g.animalId === horse));
  const ins = useMemo(() => insuranceTotal(items), [items]);
  const lent = items.filter((g) => g.details.lent);
  const run = (fn: () => Promise<Result>) => start(async () => { try { setNote(await fn()); } catch { setNote({ ok: false, message: "No signal. Nothing changed: try again." }); } });
  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-end gap-3">
        <Button variant="primary" icon="plus" onClick={() => setMode({ kind: "edit", g: null })} className="max-md:w-full">Add an item</Button>
        {items.length > 0 && (
          <>
            <div className="min-w-[9rem] max-md:flex-1"><label htmlFor="tk-f-kind" className="sr-only">Kind</label><Select id="tk-f-kind" value={kind} onChange={(e) => setKind(e.target.value)}><option value="">All kinds</option>{GEAR_KINDS.map((k) => <option key={k} value={k}>{GEAR_LABEL[k]}</option>)}</Select></div>
            <div className="min-w-[9rem] max-md:flex-1"><label htmlFor="tk-f-horse" className="sr-only">Horse</label><Select id="tk-f-horse" value={horse} onChange={(e) => setHorse(e.target.value)}><option value="">All horses</option>{horses.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</Select></div>
          </>
        )}
      </div>
      <Note r={note} />

      {items.length > 0 && (
        <section aria-label="Totals" className="grid gap-2 rounded-[16px] border border-line bg-card p-4 md:grid-cols-3">
          <p className="num text-[16px]"><span className="block text-[14.5px] text-muted">Insurance value of everything</span><span className="text-[22px] font-bold">{money(ins.total)}</span></p>
          <p className="num text-[16px]"><span className="block text-[14.5px] text-muted">Items with a value</span><span className="text-[22px] font-bold">{ins.counted} of {items.length}</span>{ins.missing > 0 && <span className="block text-[15px] text-muted">Add a value to the other {ins.missing} for a full total.</span>}</p>
          <p className="num text-[16px]"><span className="block text-[14.5px] text-muted">Lent out right now</span><span className="text-[22px] font-bold">{lent.length}</span></p>
        </section>
      )}

      {lent.length > 0 && (
        <section aria-label="Lent out" className="grid gap-2 rounded-[16px] border border-gold-line bg-gold-soft p-4">
          <h2 className="text-[18px]">Lent out</h2>
          <ul className="grid gap-1">{lent.map((g) => { const late = lentLate(g.details.lent, today); return <li key={g.id} className="long-text text-[16px]"><span className="font-semibold">{g.name}</span> is with {g.details.lent!.to} since {longDate(g.details.lent!.on)}{g.details.lent!.due ? `, due back ${longDate(g.details.lent!.due)}` : ""}{late ? <span className="font-semibold text-error"> ({late} day{late === 1 ? "" : "s"} late)</span> : ""}</li>; })}</ul>
        </section>
      )}

      {items.length === 0 ? (
        <EmptyState icon="ruler" title="Nothing here yet" body="Add saddles, bridles, blankets, your trailer and truck. Each can have photos, a value, a fit note, repairs and who has borrowed it. Truck and trailer service and registration dates go into your reminders.">
          <Button variant="primary" onClick={() => setMode({ kind: "edit", g: null })}>Add an item</Button>
        </EmptyState>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {shown.map((g) => {
            const d = g.details;
            const clean = daysSince(d.cleaned_on, today), chk = daysSince(d.checked_on, today);
            const late = lentLate(d.lent, today);
            const bits = [GEAR_LABEL[g.kind] ?? g.kind, d.brand, d.size].filter(Boolean).join(" · ");
            const svcDays = d.service_due ? Math.round((Date.parse(d.service_due) - Date.parse(today)) / 86_400_000) : null;
            const regDays = d.registration_due ? Math.round((Date.parse(d.registration_due) - Date.parse(today)) / 86_400_000) : null;
            return (
              <li key={g.id} className="grid content-start gap-2 rounded-[16px] border border-line bg-card p-4" aria-label={g.name}>
                {g.photos.length > 0 && (
                  <div className="-mx-1 flex gap-2 overflow-x-auto pb-1">
                    {g.photos.map((p) => photos[p] ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img key={p} src={photos[p]} alt={`${g.name}`} className="h-28 w-28 shrink-0 rounded-[12px] border border-line object-cover" />
                    ) : null)}
                  </div>
                )}
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <h2 className="text-[17px] long-text">{g.name}</h2>
                    <p className="text-[15px] text-muted">{bits}</p>
                  </div>
                  {g.animalId && <Badge tone="teal">Fits {names.get(g.animalId) ?? "a horse"}</Badge>}
                </div>
                <div className="flex flex-wrap gap-2">
                  {d.condition && <Badge tone={d.condition === "repair" ? "danger" : d.condition === "worn" ? "warn" : "ok"}>{conditionWords(d.condition)}</Badge>}
                  {d.lent && <Badge tone={late ? "danger" : "warn"}>{late ? "Late: " : "Lent: "}{d.lent.to}</Badge>}
                  {g.kind === "blanket" && d.fill_g != null && <Badge tone="neutral">{d.fill_g} g fill</Badge>}
                  {g.kind === "blanket" && d.waterproof != null && <Badge tone="neutral">{d.waterproof ? "Waterproof" : "Not waterproof"}</Badge>}
                </div>
                {(d.value != null || d.purchased_on) && <p className="num text-[16px]">{d.value != null ? `Worth ${money(d.value)}` : ""}{d.value != null && d.purchased_on ? " · " : ""}{d.purchased_on ? `Bought ${longDate(d.purchased_on)}` : ""}</p>}
                {d.fit && <p className="rounded-[10px] bg-side p-2.5 text-[15.5px] long-text"><span className="font-semibold">Fit note{d.fit_on ? `, ${longDate(d.fit_on)}` : ""}: </span>{d.fit}</p>}
                {isVehicle(g.kind) && (
                  <ul className="grid gap-1 text-[16px]">
                    {d.service_due && <li>Service due {longDate(d.service_due)} {svcDays != null && <Badge tone={svcDays < 0 ? "danger" : svcDays <= 30 ? "warn" : "ok"}>{svcDays < 0 ? `${-svcDays} days late` : `${svcDays} days`}</Badge>}</li>}
                    {d.registration_due && <li>Registration due {longDate(d.registration_due)} {regDays != null && <Badge tone={regDays < 0 ? "danger" : regDays <= 30 ? "warn" : "ok"}>{regDays < 0 ? `${-regDays} days late` : `${regDays} days`}</Badge>}</li>}
                    {d.mileage != null && <li className="text-muted">{d.mileage.toLocaleString("en-US")} miles</li>}
                    {d.vin && <li className="text-muted">VIN {d.vin}</li>}
                  </ul>
                )}
                <p className="text-[15.5px] text-muted">
                  {clean != null ? `Cleaned ${ago(clean)}` : "Never marked cleaned"} · {chk != null ? `Checked ${ago(chk)}` : "Never marked checked"}
                </p>
                {g.serial && <p className="text-[15px] text-muted">Serial: {g.serial}</p>}
                {g.notes && <p className="text-[15px] text-muted long-text">{g.notes}</p>}
                {(d.repairs?.length ?? 0) > 0 && (
                  <details className="text-[15.5px]">
                    <summary className="cursor-pointer text-muted">Repairs ({d.repairs!.length}{repairCost(d.repairs) > 0 ? `, ${money(repairCost(d.repairs))}` : ""})</summary>
                    <ul className="mt-1 grid gap-0.5">{d.repairs!.map((r, i) => <li key={`${r.on}${i}`} className="long-text">{longDate(r.on)}: {r.what}{r.cost != null ? ` (${money(r.cost)})` : ""}</li>)}</ul>
                  </details>
                )}
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="secondary" disabled={pending} onClick={() => run(() => markAction(g.id, "cleaned"))} aria-label={`Mark ${g.name} cleaned today`}>Cleaned today</Button>
                  <Button size="sm" variant="secondary" disabled={pending} onClick={() => run(() => markAction(g.id, "checked"))} aria-label={`Mark ${g.name} checked today`}>Checked today</Button>
                  {d.lent ? <Button size="sm" variant="secondary" disabled={pending} onClick={() => run(() => returnedAction(g.id))} aria-label={`Back in the tack room: ${g.name}`}>Back in the tack room</Button>
                    : <Button size="sm" variant="ghost" onClick={() => setMode({ kind: "lend", g })} aria-label={`Lend out ${g.name}`}>Lend out</Button>}
                  <Button size="sm" variant="ghost" onClick={() => setMode({ kind: "repair", g })} aria-label={`Log repair for ${g.name}`}>Log repair</Button>
                  <Button size="sm" variant="ghost" icon="pencil" onClick={() => setMode({ kind: "edit", g })} aria-label={`Edit ${g.name}`}>Edit</Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <FormDialog open={mode?.kind === "edit"} onClose={() => setMode(null)} title={mode?.kind === "edit" && mode.g ? "Change item" : "Add an item"} wide
        action={saveGearAction} submitLabel={mode?.kind === "edit" && mode.g ? "Save changes" : "Add item"} onDone={(r) => { setNote(r); setMode(null); }}
        deleteLabel="Delete" onDelete={mode?.kind === "edit" && mode.g ? () => deleteGearAction(mode.g!.id) : undefined}>
        {mode?.kind === "edit" && <GearFields g={mode.g} horses={horses} onNote={setNote} />}
      </FormDialog>
      <FormDialog open={mode?.kind === "lend"} onClose={() => setMode(null)} title={mode?.kind === "lend" ? `Lend ${mode.g.name}` : "Lend"}
        action={lendAction} submitLabel="Save" onDone={(r) => { setNote(r); setMode(null); }}>
        {mode?.kind === "lend" && (
          <>
            <input type="hidden" name="id" value={mode.g.id} />
            <Field label="Who has it" htmlFor="ln-to"><TextInput id="ln-to" name="to" required maxLength={80} autoFocus /></Field>
            <Field label="Due back (optional)" htmlFor="ln-due"><TextInput id="ln-due" name="due" type="date" min={today} /></Field>
          </>
        )}
      </FormDialog>
      <FormDialog open={mode?.kind === "repair"} onClose={() => setMode(null)} title={mode?.kind === "repair" ? `Repair: ${mode.g.name}` : "Repair"}
        action={repairAction} submitLabel="Save repair" onDone={(r) => { setNote(r); setMode(null); }}>
        {mode?.kind === "repair" && (
          <>
            <input type="hidden" name="id" value={mode.g.id} />
            <Field label="What was fixed" htmlFor="rp-what"><TextInput id="rp-what" name="what" required maxLength={200} autoFocus placeholder="For example: Replaced billet" /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Day" htmlFor="rp-on"><TextInput id="rp-on" name="on" type="date" defaultValue={today} max={today} /></Field>
              <Field label="Cost ($, optional)" htmlFor="rp-cost"><TextInput id="rp-cost" name="cost" type="number" inputMode="decimal" min={0} step="any" /></Field>
            </div>
          </>
        )}
      </FormDialog>
    </div>
  );
}

function GearFields({ g, horses, onNote }: { g: Gear | null; horses: Horse[]; onNote: (r: Result) => void }) {
  const [kind, setKind] = useState(g?.kind ?? "saddle");
  const d = g?.details ?? {};
  return (
    <>
      {g && <input type="hidden" name="id" value={g.id} />}
      <Field label="Name" htmlFor="tk-name"><TextInput id="tk-name" name="name" required maxLength={120} defaultValue={g?.name ?? ""} placeholder="For example: Western saddle, 16 inch" /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Kind" htmlFor="tk-kind"><Select id="tk-kind" name="kind" value={kind} onChange={(e) => setKind(e.target.value)}>{GEAR_KINDS.map((k) => <option key={k} value={k}>{GEAR_LABEL[k]}</option>)}</Select></Field>
        <Field label="Fits horse" htmlFor="tk-horse"><Select id="tk-horse" name="horse" defaultValue={g?.animalId ?? ""}><option value="">Any or none</option>{horses.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</Select></Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Brand (optional)" htmlFor="tk-brand"><TextInput id="tk-brand" name="brand" maxLength={80} defaultValue={d.brand ?? ""} /></Field>
        <Field label="Size (optional)" htmlFor="tk-size"><TextInput id="tk-size" name="size" maxLength={40} defaultValue={d.size ?? ""} /></Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Worth ($)" htmlFor="tk-value" hint="For your insurance total"><TextInput id="tk-value" name="value" type="number" inputMode="decimal" min={0} step="any" defaultValue={d.value ?? ""} aria-describedby="tk-value-hint" /></Field>
        <Field label="Bought on" htmlFor="tk-bought"><TextInput id="tk-bought" name="purchased_on" type="date" defaultValue={d.purchased_on ?? ""} /></Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Condition" htmlFor="tk-cond"><Select id="tk-cond" name="condition" defaultValue={d.condition ?? ""}><option value="">Not set</option>{CONDITIONS.map(([k, w]) => <option key={k} value={k}>{w}</option>)}</Select></Field>
        <Field label="Serial number (optional)" htmlFor="tk-serial" hint="Handy for a theft report"><TextInput id="tk-serial" name="serial" maxLength={80} defaultValue={g?.serial ?? ""} aria-describedby="tk-serial-hint" /></Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Last cleaned" htmlFor="tk-cl"><TextInput id="tk-cl" name="cleaned_on" type="date" defaultValue={d.cleaned_on ?? ""} /></Field>
        <Field label="Last checked" htmlFor="tk-ck" hint="Stitching, tree, billets"><TextInput id="tk-ck" name="checked_on" type="date" defaultValue={d.checked_on ?? ""} aria-describedby="tk-ck-hint" /></Field>
      </div>
      {kind === "blanket" && (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Fill (grams)" htmlFor="tk-fill" hint="0 sheet, 100 light, 200 medium, 300 heavy"><TextInput id="tk-fill" name="fill_g" type="number" inputMode="numeric" min={0} max={1000} defaultValue={d.fill_g ?? ""} aria-describedby="tk-fill-hint" /></Field>
          <Field label="Waterproof" htmlFor="tk-wp"><Select id="tk-wp" name="waterproof" defaultValue={d.waterproof == null ? "" : d.waterproof ? "yes" : "no"}><option value="">Not sure</option><option value="yes">Yes</option><option value="no">No</option></Select></Field>
        </div>
      )}
      {isVehicle(kind) && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Next service due" htmlFor="tk-svc" hint="Goes in your reminders"><TextInput id="tk-svc" name="service_due" type="date" defaultValue={d.service_due ?? ""} aria-describedby="tk-svc-hint" /></Field>
            <Field label="Registration due" htmlFor="tk-reg" hint="Goes in your reminders"><TextInput id="tk-reg" name="registration_due" type="date" defaultValue={d.registration_due ?? ""} aria-describedby="tk-reg-hint" /></Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="VIN (optional)" htmlFor="tk-vin"><TextInput id="tk-vin" name="vin" maxLength={40} defaultValue={d.vin ?? ""} /></Field>
            <Field label="Miles (optional)" htmlFor="tk-mi"><TextInput id="tk-mi" name="mileage" type="number" inputMode="numeric" min={0} defaultValue={d.mileage ?? ""} /></Field>
          </div>
        </>
      )}
      {!isVehicle(kind) && <Field label="Fit note (optional)" htmlFor="tk-fit" hint="How it fits: tree width, pad, girth, rubs. Dated when you change it."><TextArea id="tk-fit" name="fit" maxLength={600} rows={3} defaultValue={d.fit ?? ""} aria-describedby="tk-fit-hint" /></Field>}
      <Field label="Notes (optional)" htmlFor="tk-notes"><TextArea id="tk-notes" name="notes" maxLength={1000} rows={2} defaultValue={g?.notes ?? ""} /></Field>
      {g ? <Photos g={g} onNote={onNote} /> : <p className="text-[15px] text-muted">Save it first, then add photos.</p>}
    </>
  );
}

// Photos are shrunk on the phone first (about 1600 pixels wide) so they upload fast on a weak signal.
async function shrink(file: File): Promise<File> {
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    const blob: Blob | null = await new Promise((res) => c.toBlob(res, "image/jpeg", 0.8));
    return blob ? new File([blob], "photo.jpg", { type: "image/jpeg" }) : file;
  } catch { return file; }
}

function Photos({ g, onNote }: { g: Gear; onNote: (r: Result) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<Result | null>(null);
  const say = (r: Result) => { setMsg(r); onNote(r); };
  return (
    <div className="grid gap-2 rounded-[12px] border border-line p-3">
      <p className="font-semibold">Photos ({g.photos.length} of 6)</p>
      <input ref={ref} type="file" accept="image/*" className="sr-only" id="tk-photo" aria-label="Choose a photo" onChange={(e) => {
        const f = e.target.files?.[0];
        e.target.value = "";
        if (!f) return;
        start(async () => {
          try { const fd = new FormData(); fd.set("id", g.id); fd.set("photo", await shrink(f)); say(await photoAction(null, fd)); } catch { say({ ok: false, message: "No signal. The photo didn't upload: try again." }); }
        });
      }} />
      <div className="flex flex-wrap gap-2">
        <Button disabled={pending || g.photos.length >= 6} icon="camera" onClick={() => ref.current?.click()}>{pending ? "Uploading..." : "Add a photo"}</Button>
        {g.photos.map((p, i) => (
          <Button key={p} variant="ghost" size="sm" disabled={pending} onClick={() => start(async () => { try { say(await removePhotoAction(g.id, p)); } catch { say({ ok: false, message: "No signal. Nothing changed: try again." }); } })}>Remove photo {i + 1}</Button>
        ))}
      </div>
      <Note r={msg} />
      <p className="text-[15px] text-muted">The new photo shows on the card after you close this window.</p>
    </div>
  );
}
