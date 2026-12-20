"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@core/supabase/client";
import { addHorseFiles, type HorseFileIn } from "../actions/add-horse-files";
import { Button } from "@core/ui";
import { HORSE_FILE_KINDS } from "@features/uploads-documents";
import { BYTES_PER_KB, HEX_RADIX, REF_TEXT } from "../domain/text-limits";
import type { UploadLimits } from "../services/upload-limits";
import { mbToBytes } from "../domain/bytes";

const TYPE_BY_EXT: Record<string, string> = { pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", heic: "image/heic", heif: "image/heif", webp: "image/webp" };
const safe = (n: string) => n.replace(/[^\w.-]+/g, "_").slice(-REF_TEXT) || "file";

async function sha256(f: File) {
  const d = await crypto.subtle.digest("SHA-256", await f.arrayBuffer());
  return [...new Uint8Array(d)].map((b) => b.toString(HEX_RADIX).padStart(2, "0")).join("");
}

// Add papers, Equi-Stat records, Coggins and other files (PDF or photo) to one horse. Files go straight from the
// phone or laptop to the member's private folder, then are tied to the horse and shared with its people.
export function HorseFilesUpload({ animalId, horseName, limits }: { animalId: string; horseName: string; limits: UploadLimits }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState("registration_certificate");
  const [title, setTitle] = useState("");
  const [picked, setPicked] = useState<File[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  async function send() {
    if (!picked.length) { setErr("Pick a PDF or photo first."); return; }
    setErr(null); setDone(null);
    const sb = supabaseBrowser();
    const { data } = await sb.auth.getUser();
    if (!data.user) { setErr("Sign in again, then try once more."); return; }
    const batch = crypto.randomUUID();
    const out: HorseFileIn[] = [];
    try {
      for (const [i, f] of picked.entries()) {
        setBusy(`Uploading ${i + 1} of ${picked.length}…`);
        const type = TYPE_BY_EXT[f.name.split(".").pop()?.toLowerCase() ?? ""] ?? f.type;
        if (!/^(application\/pdf|image\/)/.test(type)) { setErr(`${f.name} isn't a PDF or photo.`); return; }
        if (f.size > mbToBytes(limits.fileMb)) { setErr(`${f.name} is over ${limits.fileMb} MB.`); return; }
        const path = `${data.user.id}/horse-files/${batch}/${i}-${safe(f.name)}`;
        const { error } = await sb.storage.from("records").upload(path, f, { contentType: type, upsert: false });
        if (error) { setErr(`${f.name} didn't upload. Check your signal and try again.`); return; }
        out.push({ path, name: f.name, type, size: f.size, sha256: await sha256(f) });
      }
      setBusy("Saving…");
      const res = await addHorseFiles(animalId, kind, title, out);
      if (res.error) { setErr(res.error); return; }
      setDone(`Saved ${res.added} file${res.added === 1 ? "" : "s"} to ${horseName}.${res.duplicates ? ` ${res.duplicates} ${res.duplicates === 1 ? "was" : "were"} already here.` : ""}`);
      setPicked([]); setTitle("");
      router.refresh();
    } finally {
      setBusy(null);
    }
  }

  return (
    <section aria-labelledby="add-file-h" className="grid gap-3 rounded-[16px] border border-line bg-card p-4" data-testid="horse-files-upload">
      <h2 id="add-file-h" className="text-[18px]">Add papers or files</h2>
      <p className="text-[15px] text-muted">Registration papers, Equi-Stat records, Coggins, vet records and photos. PDF or photo, up to 20 at a time. Everyone on {horseName}&rsquo;s People list can open them.</p>
      <div className="field">
        <label htmlFor="file-kind">What is it?</label>
        <select id="file-kind" value={kind} onChange={(e) => setKind(e.target.value)} className="input min-h-14 md:min-h-12">
          {HORSE_FILE_KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </div>
      <div className="field">
        <label htmlFor="file-title">Name it <span className="font-normal text-muted">optional</span></label>
        <input id="file-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder="AQHA papers" className="input min-h-14 md:min-h-12" />
      </div>
      <input ref={input} id="horse-file-input" type="file" multiple aria-label="PDF or photo files for this horse" accept="application/pdf,image/*,.pdf,.heic" className="sr-only"
        onChange={(e) => { setPicked(Array.from(e.target.files ?? []).slice(0, limits.files)); setErr(null); setDone(null); e.target.value = ""; }} data-testid="horse-file-input" />
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" icon="file" onClick={() => input.current?.click()} disabled={Boolean(busy)}>{picked.length ? "Pick different files" : "Pick PDF or photo"}</Button>
        <Button variant="primary" icon="check" onClick={send} disabled={Boolean(busy) || !picked.length} data-testid="horse-file-save">{busy ?? "Save to horse"}</Button>
      </div>
      {picked.length > 0 && <ul className="grid gap-1 text-[15px]">{picked.map((f) => <li key={f.name + f.size} className="long-text">{f.name} <span className="text-muted tabular-nums">· {Math.max(1, Math.round(f.size / BYTES_PER_KB))} KB</span></li>)}</ul>}
      {err && <p role="alert" className="error-box">{err}</p>}
      {done && <p role="status" className="notice">{done}</p>}
    </section>
  );
}
