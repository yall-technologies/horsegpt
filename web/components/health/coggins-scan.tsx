"use client";
import { useRef, useState } from "react";
import { supabaseBrowser } from "@core/supabase/client";
import { readCogginsAction } from "@/app/(app)/health/coggins/actions";
import type { CogginsForm } from "@features/uploads-documents";
import { Button } from "@core/ui";
import { cx } from "@core/ui/cx";
import { Icon } from "@core/ui/icons";

import { need } from "@core/data/need";
import { withoutLocation } from "@core/photos/strip-location";
import { HorseOptions } from "@/components/horses/horse-options";
import { CogginsCheck } from "./coggins-check";
// Scan a Coggins: take a photo or pick a PDF, the AI reads the dates, the member checks them and taps Save. Typing it is only ever their own choice.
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
  const [note, setNote] = useState<{ ok: boolean; text: string; newPhoto?: boolean } | null>(null);
  const [form, setForm] = useState<CogginsForm | null>(null);
  const [filePath, setFilePath] = useState("");
  // Every new paper gets its own number, so nothing saved from the one before shows on it.
  const [paper, setPaper] = useState(0);
  const [savedPaper, setSavedPaper] = useState<number | null>(null);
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
    if (!r.ok) { setNote({ ok: false, text: r.message, newPhoto: r.newPhoto }); return; }
    if ("waiting" in r) { setNote({ ok: true, text: r.message }); return; }
    setFilePath(r.filePath); setForm(r.form); setPaper((n) => n + 1); setNote({ ok: true, text: r.message });
  }

  const saved = savedPaper === paper;
  const typeIt = () => { setForm({ testDate: "", expiresOn: "", result: "", lab: "", accessionNo: "", vetName: "", horseName: "" }); setFilePath(""); setPaper((n) => n + 1); setNote(null); };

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
        <Button variant="primary" icon="camera" disabled={Boolean(busy)} aria-busy={Boolean(busy)} onClick={() => input.current?.click()}>{busy ?? (note?.newPhoto ? "Take a new photo" : "Scan Coggins (photo or PDF)")}</Button>
        {(!form || saved) && <Button variant="secondary" disabled={Boolean(busy)} onClick={typeIt}>{form ? "Type another paper" : "Type it instead"}</Button>}
      </div>
      {note && <p role="status" className={cx("flex items-start gap-2 rounded-[12px] border px-3 py-3 text-[16px] font-semibold", note.ok ? "border-[#B9D8BF] bg-ok-soft" : "border-gold-line bg-gold-soft")}>
        <Icon name={note.ok ? "check" : "alert"} className="mt-0.5 shrink-0" />{note.text}</p>}
      {form && <CogginsCheck key={paper} horse={horse} filePath={filePath} form={form} onChange={setForm} onSaved={() => setSavedPaper(paper)} />}
    </div>
  );
}
