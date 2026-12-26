"use client";
import { useActionState, useRef, useState } from "react";
import { supabaseBrowser } from "@core/supabase/client";
import { readCogginsAction, saveCogginsAction } from "@/app/(app)/health/coggins/actions";
import type { CogginsForm } from "@features/uploads-documents";
import { Button } from "@core/ui";
import { cx } from "@core/ui/cx";
import { Icon } from "@core/ui/icons";

import { need } from "@core/data/need";
import { withoutLocation } from "@core/photos/strip-location";
import { HorseOptions } from "@/components/horses/horse-options";
// Scan a Coggins: take a photo or pick a PDF, the AI reads the dates, the member checks them and taps Save.
// Photos are made smaller on the phone (long side 2000 px, JPEG) so text stays readable and uploads are quick.
const LONG_SIDE = 2000;
async function shrink(f: File): Promise<Blob> {
  if (f.type === "application/pdf") return f;
  try {
    const bmp = await createImageBitmap(f);
    const k = Math.min(1, LONG_SIDE / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    return await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("jpeg"))), "image/jpeg", 0.88));
  } catch { return f; }
}
async function sha256(b: Blob) {
  const d = await crypto.subtle.digest("SHA-256", await b.arrayBuffer());
  return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

export function CogginsScan({ horses, horseId }: { horses: { id: string; name: string }[]; horseId?: string }) {
  const [horse, setHorse] = useState(horseId ?? (horses.length === 1 ? need(horses[0], "horses[0]").id : ""));
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [form, setForm] = useState<CogginsForm | null>(null);
  const [filePath, setFilePath] = useState("");
  const [saved, save, saving] = useActionState(saveCogginsAction, null);
  const input = useRef<HTMLInputElement>(null);

  async function picked(f: File | undefined) {
    if (!f) return;
    if (!horse) { setNote({ ok: false, text: "Pick the horse first." }); return; }
    const isPdf = f.type === "application/pdf" || /\.pdf$/i.test(f.name);
    if (!isPdf && !f.type.startsWith("image/")) { setNote({ ok: false, text: "Pick a photo or a PDF." }); return; }
    setNote(null); setForm(null);
    const sb = supabaseBrowser();
    const { data } = await sb.auth.getUser();
    if (!data.user) { setNote({ ok: false, text: "Sign in again, then try once more." }); return; }
    setBusy("Uploading…");
    const blob = await shrink(f);
    const type = isPdf ? "application/pdf" : "image/jpeg";
    const name = isPdf ? f.name : f.name.replace(/\.[^.]+$/, "") + ".jpg";
    const path = `${data.user.id}/horse-files/${crypto.randomUUID()}/coggins-${name.replace(/[^\w.-]+/g, "_").slice(-60)}`;
    const clean = await withoutLocation(blob);
    const up = await sb.storage.from("records").upload(path, clean, { contentType: type, upsert: false });
    if (up.error) { setBusy(null); setNote({ ok: false, text: "It didn't upload. Check your signal and try again." }); return; }
    setBusy("Reading the dates…");
    const r = await readCogginsAction(horse, { path, name, type, size: clean.size, sha256: await sha256(clean) }).catch(() => null);
    setBusy(null);
    if (!r) { setNote({ ok: false, text: "No signal, or the server didn't answer. Try again." }); return; }
    if (!r.ok) { setNote({ ok: false, text: r.message }); return; }
    setFilePath(r.filePath ?? path); setForm(r.form); setNote({ ok: r.read, text: r.message });
  }

  const set = (k: keyof CogginsForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm((x) => (x ? { ...x, [k]: e.target.value } : x));
  const typeIt = () => { setForm({ testDate: "", expiresOn: "", result: "", lab: "", accessionNo: "", vetName: "", horseName: "" }); setNote(null); };

  return (
    <div className="grid gap-4" data-testid="coggins-scan">
      {!horseId && (
        <div className="field">
          <label htmlFor="cg-horse">Horse</label>
          <select id="cg-horse" className="input min-h-12" value={horse} onChange={(e) => setHorse(e.target.value)}>
            <option value="">Pick a horse</option>
            <HorseOptions horses={horses} />
          </select>
        </div>
      )}
      <input ref={input} type="file" accept="image/*,application/pdf" className="sr-only" aria-label="Coggins photo or PDF" data-testid="coggins-file"
        onChange={(e) => { void picked(e.target.files?.[0]); e.target.value = ""; }} />
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" icon="camera" disabled={Boolean(busy)} aria-busy={Boolean(busy)} onClick={() => input.current?.click()}>{busy ?? "Scan Coggins (photo or PDF)"}</Button>
        {!form && <Button variant="secondary" onClick={typeIt}>Type it instead</Button>}
      </div>
      {note && <p role="status" className={cx("flex items-start gap-2 rounded-[12px] border px-3 py-3 text-[16px] font-semibold", note.ok ? "border-[#B9D8BF] bg-ok-soft" : "border-gold-line bg-gold-soft")}>
        <Icon name={note.ok ? "check" : "alert"} className="mt-0.5 shrink-0" />{note.text}</p>}
      {form && (
        <form action={save} className="grid gap-3 rounded-[16px] border border-line bg-card p-4" aria-label="Check the Coggins and save">
          <input type="hidden" name="horse" value={horse} />
          <input type="hidden" name="filePath" value={filePath} />
          {form.horseName && <p className="text-[15px] text-muted">Name on the paper: <b>{form.horseName}</b></p>}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="field"><label htmlFor="cg-test">Test date (blood drawn)</label><input id="cg-test" name="testDate" type="date" className="input min-h-12" value={form.testDate} onChange={set("testDate")} required /></div>
            <div className="field"><label htmlFor="cg-exp">Good until</label><input id="cg-exp" name="expiresOn" type="date" className="input min-h-12" value={form.expiresOn} onChange={set("expiresOn")} />
              <p className="hint">Left empty, it is 12 months after the test.</p></div>
            <div className="field"><label htmlFor="cg-res">Result</label>
              <select id="cg-res" name="result" className="input min-h-12" value={form.result} onChange={set("result")}>
                <option value="">Not shown</option><option value="negative">Negative</option><option value="positive">Positive</option>
              </select></div>
            <div className="field"><label htmlFor="cg-acc">Accession or form number</label><input id="cg-acc" name="accessionNo" className="input min-h-12" value={form.accessionNo} onChange={set("accessionNo")} /></div>
            <div className="field"><label htmlFor="cg-vet">Vet</label><input id="cg-vet" name="vetName" className="input min-h-12" value={form.vetName} onChange={set("vetName")} /></div>
            <div className="field"><label htmlFor="cg-lab">Lab</label><input id="cg-lab" name="lab" className="input min-h-12" value={form.lab} onChange={set("lab")} /></div>
          </div>
          <Button type="submit" variant="primary" disabled={saving} aria-busy={saving}>{saving ? "Saving…" : "Save Coggins"}</Button>
          {saved && <p role="status" className={cx("rounded-[12px] border px-3 py-3 text-[16px] font-semibold", saved.ok ? "border-[#B9D8BF] bg-ok-soft" : "border-[#E7B8B1] bg-error-soft")}>{saved.message}</p>}
        </form>
      )}
    </div>
  );
}
