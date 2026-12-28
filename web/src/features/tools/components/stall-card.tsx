"use client";
import Link from "next/link";
import { useId, useState, useTransition } from "react";
import { Field, FormNote, Select, TextArea } from "@/components/care/fields";
import { Button } from "@core/ui/button";
import { useBrowserValue } from "@core/ui/use-browser-value";
import { useOnHydrated } from "@core/ui/use-on-hydrated";
import { saveStallCardAction } from "../actions/save-stall-card";
import { OFFLINE, type ToolResult } from "../domain/form";
import {
  CARD_MOST, buildCard, knownChoices, phoneChoices, qrValue, sameChoices, startChoices, type CardSource, type StallCardChoices,
} from "../domain/stall-card";
import { PrintStyles } from "./print-styles";
import { DownloadQr } from "./qr";
import { StallCardFace } from "./stall-card-face";
import { useToolsRules } from "./tools-rules";

const QR_WORDS: [StallCardChoices["qr"], string][] = [["text", "The card's text (reads with no signal)"], ["page", "The horse's page in HorseGPT (members only)"], ["none", "No QR code"]];
const BOX = "flex min-h-11 items-center gap-3 rounded-[12px] border border-line bg-card px-3 py-2";
const TICK = "h-5 w-5 shrink-0 accent-[#095751]";

/** One horse's stall card: pick what goes on it, save the choices to the account, print what is on the screen. */
export function StallCard({ horseId, path, source, saved, ready }: {
  horseId: string; path: string; source: CardSource; saved: StallCardChoices | null; ready: boolean;
}) {
  const id = useId();
  const rules = useToolsRules();
  const oldKey = `hg_stall_${horseId}`;
  const [stored, setStored] = useState(() => (saved ? knownChoices(saved, source) : null));
  const [picks, setPicks] = useState(() => startChoices(saved, source));
  const [fromPhone, setFromPhone] = useState(false);
  const [result, setResult] = useState<ToolResult>(null);
  const [saving, startSaving] = useTransition();
  const origin = useBrowserValue(() => window.location.origin, "");

  const forget = () => { try { localStorage.removeItem(oldKey); } catch { /* private mode */ } };
  // Choices an older version kept only on this phone: start from them until the account has a card.
  useOnHydrated(() => {
    if (saved) { if (ready) forget(); return; }
    let raw: string | null = null;
    try { raw = localStorage.getItem(oldKey); } catch { /* private mode */ }
    const old = phoneChoices(raw, picks);
    if (old) { setPicks(knownChoices(old, source)); setFromPhone(true); }
  });

  const change = (next: Partial<StallCardChoices>) => { setResult(null); setPicks((p) => ({ ...p, ...next })); };
  const save = () => startSaving(async () => {
    const sent = picks;
    let r: ToolResult;
    try { r = await saveStallCardAction(horseId, sent); } catch { r = { ok: false, message: OFFLINE }; }
    setResult(r);
    if (r?.ok) { setStored(sent); setFromPhone(false); forget(); }
  });

  const card = buildCard(source, picks);
  const value = qrValue(picks, card, origin ? `${origin}${path}` : "", rules.stallQr);
  const changed = stored !== null && !sameChoices(picks, stored);

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_1.1fr]">
      <PrintStyles />
      <div className="grid content-start gap-4" data-noprint>
        <p role="note" className="notice"><span className="font-semibold">Heads up: </span>A stall card shows phone numbers to anyone walking past the stall. Only put on numbers you&rsquo;re happy to share that way.</p>
        <fieldset className="grid gap-2">
          <legend className="mb-1 font-semibold">Contacts on the card</legend>
          {source.contacts.length === 0 ? <p className="text-muted"><span>No emergency contacts yet.</span> <Link href="/tools/emergency" className="inline-flex min-h-11 items-center">Add emergency contacts</Link></p>
            : source.contacts.map((c) => (
              <label key={c.id} className={BOX}>
                <input type="checkbox" className={TICK} checked={picks.contactIds.includes(c.id)}
                  onChange={(e) => change({ contactIds: e.target.checked ? [...picks.contactIds, c.id] : picks.contactIds.filter((p) => p !== c.id) })} />
                <span className="min-w-0 long-text">{c.name}{c.relation ? ` (${c.relation})` : ""}: <span className="num whitespace-nowrap">{c.phone}</span></span>
              </label>
            ))}
        </fieldset>
        <Field label="Vet" htmlFor={`${id}-v`} hint={source.vets.length ? undefined : "No vet saved yet. Add your vet under the horse's health and schedule, then they show up here."}>
          <Select id={`${id}-v`} value={picks.vetId ?? ""} onChange={(e) => change({ vetId: e.target.value || null })}>
            {source.vets.map((v) => <option key={v.id} value={v.id}>{v.name}{v.business ? `, ${v.business}` : ""}</option>)}
            <option value="">Don&rsquo;t show a vet</option>
          </Select>
        </Field>
        <label className={BOX}><input type="checkbox" className={TICK} checked={picks.showFeeding} onChange={(e) => change({ showFeeding: e.target.checked })} /><span>Show feeding</span></label>
        <label className={BOX}><input type="checkbox" className={TICK} checked={picks.showMedications} onChange={(e) => change({ showMedications: e.target.checked })} /><span>Show medications</span></label>
        <Field label="Allergies and notes" htmlFor={`${id}-n`} hint="For example: No penicillin. Kicks when fed. Stays in if it storms.">
          <TextArea id={`${id}-n`} value={picks.notes} maxLength={CARD_MOST.notes} rows={3} onChange={(e) => change({ notes: e.target.value })} aria-describedby={`${id}-n-hint`} />
        </Field>
        {rules.stallQr && (
          <Field label="QR code on the card" htmlFor={`${id}-q`}>
            <Select id={`${id}-q`} value={picks.qr} onChange={(e) => change({ qr: QR_WORDS.find(([k]) => k === e.target.value)?.[0] ?? "text" })}>
              {QR_WORDS.map(([k, words]) => <option key={k} value={k}>{words}</option>)}
            </Select>
          </Field>
        )}
        <div aria-live="polite">
          {changed ? <p className="rounded-[12px] border border-gold-line bg-gold-soft px-3 py-2"><span className="font-semibold">Changes not saved. </span>Press Save card to keep them. Printing uses what is on the screen.</p>
            : fromPhone ? <p className="rounded-[12px] border border-gold-line bg-gold-soft px-3 py-2"><span className="font-semibold">Changes not saved. </span>These choices are only on this phone. Press Save card to keep them in your account.</p>
            : stored === null ? <p className="text-muted">This card isn&rsquo;t saved to your account yet.</p> : null}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" onClick={save} disabled={saving || !ready}>{saving ? "Saving…" : "Save card"}</Button>
          <Button icon="file" disabled={!ready} onClick={() => window.print()}>Print the card</Button>
          {value && ready && <DownloadQr text={value} fileName={`stall-card-${card.callName}`} level="L" />}
        </div>
        <FormNote result={result ? { ok: result.ok, message: result.message } : null} />
      </div>
      <div data-print className="min-w-0 content-start"><StallCardFace card={card} qr={picks.qr} value={value} /></div>
    </div>
  );
}
