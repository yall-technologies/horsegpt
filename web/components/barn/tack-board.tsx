"use client";
import { useState } from "react";
import { deleteTackAction, saveTackAction, type ActionResult } from "@/app/(app)/barn/actions";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { Badge, Button, EmptyState } from "@/components/ui";
import { TACK_KINDS, TACK_LABEL, type Tack } from "@/lib/barn-shared";
import { FormDialog, Note } from "./kit";

type Horse = { id: string; name: string };
const fmtDay = (ymd: string) => new Date(`${ymd}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

/** Tack list with a fit note for the horse each piece is fitted to. */
export function TackBoard({ items, horses }: { items: Tack[]; horses: Horse[] }) {
  const [note, setNote] = useState<ActionResult | null>(null);
  const [editing, setEditing] = useState<Tack | "new" | null>(null);
  const names = new Map(horses.map((h) => [h.id, h.name]));
  return (
    <div className="grid gap-5">
      <div><Button variant="primary" icon="plus" onClick={() => setEditing("new")} className="max-md:w-full">Add tack</Button></div>
      <Note r={note} />
      {items.length === 0 ? (
        <EmptyState icon="ruler" title="No tack yet" body="Add saddles, bridles and blankets. Pick the horse each one fits and write a fit note: pad, girth, how it sits.">
          <Button variant="primary" onClick={() => setEditing("new")}>Add tack</Button>
        </EmptyState>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {items.map((t) => (
            <li key={t.id} className="grid content-start gap-1.5 rounded-[16px] border border-line bg-card p-4" aria-label={t.name}>
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <h2 className="text-[17px] long-text">{t.name}</h2>
                  <p className="text-[14.5px] text-muted">{[TACK_LABEL[t.kind] ?? t.kind, t.brand, t.size].filter(Boolean).join(" · ")}</p>
                </div>
                {t.animalId && <Badge tone="teal">Fits {names.get(t.animalId) ?? "a horse"}</Badge>}
              </div>
              {t.fit && <p className="rounded-[10px] bg-side p-2.5 text-[15px] long-text"><span className="font-semibold">Fit note{t.fitOn ? `, ${fmtDay(t.fitOn)}` : ""}: </span>{t.fit}</p>}
              {t.serial && <p className="text-[14.5px] text-muted">Serial: {t.serial}</p>}
              {t.notes && <p className="text-[15px] text-muted long-text">{t.notes}</p>}
              <Button size="sm" variant="ghost" icon="pencil" onClick={() => setEditing(t)} className="justify-self-start" aria-label={`Edit ${t.name}`}>Edit</Button>
            </li>
          ))}
        </ul>
      )}
      <FormDialog open={editing !== null} onClose={() => setEditing(null)} title={editing === "new" || editing === null ? "Add tack" : "Change tack"}
        action={saveTackAction} submitLabel={editing === "new" || editing === null ? "Add tack" : "Save changes"} onDone={(r) => { setNote(r); setEditing(null); }}
        deleteLabel="Delete" onDelete={editing && editing !== "new" ? () => deleteTackAction(editing.id) : undefined}>
        {editing !== null && (
          <>
            {editing !== "new" && <input type="hidden" name="id" value={editing.id} />}
            {(() => { const t = editing === "new" ? null : editing; return (
              <>
                <Field label="Name" htmlFor="tk-name"><TextInput id="tk-name" name="name" required maxLength={120} defaultValue={t?.name ?? ""} placeholder="For example: Western saddle, 16 inch" /></Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Kind" htmlFor="tk-kind"><Select id="tk-kind" name="kind" defaultValue={t?.kind ?? "saddle"}>{TACK_KINDS.map((k) => <option key={k} value={k}>{TACK_LABEL[k]}</option>)}</Select></Field>
                  <Field label="Fits horse" htmlFor="tk-horse"><Select id="tk-horse" name="horse" defaultValue={t?.animalId ?? ""}><option value="">Any or none</option>{horses.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</Select></Field>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Brand (optional)" htmlFor="tk-brand"><TextInput id="tk-brand" name="brand" maxLength={80} defaultValue={t?.brand ?? ""} /></Field>
                  <Field label="Size (optional)" htmlFor="tk-size"><TextInput id="tk-size" name="size" maxLength={40} defaultValue={t?.size ?? ""} /></Field>
                </div>
                <Field label="Fit note (optional)" htmlFor="tk-fit" hint="How it fits this horse: tree width, pad, girth, rubs. Saved with today's date."><TextArea id="tk-fit" name="fit" maxLength={600} rows={3} defaultValue={t?.fit ?? ""} /></Field>
                <Field label="Serial number (optional)" htmlFor="tk-serial" hint="Handy for a theft report"><TextInput id="tk-serial" name="serial" maxLength={80} defaultValue={t?.serial ?? ""} /></Field>
                <Field label="Notes (optional)" htmlFor="tk-notes"><TextArea id="tk-notes" name="notes" maxLength={1000} rows={2} defaultValue={t?.notes ?? ""} /></Field>
              </>
            ); })()}
          </>
        )}
      </FormDialog>
    </div>
  );
}
