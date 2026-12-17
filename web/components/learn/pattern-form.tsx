"use client";
import { useId, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, buttonClass } from "@/components/ui";
import { savePattern } from "@/app/(app)/learn/actions";
import { DISCIPLINES, FILE_KINDS, LIMITS, ORGS, fileProblem, orgByCode, parseSteps } from "@/lib/learn-core";
import type { Barn } from "@/lib/data/learn";
import { ShareWith } from "./share-with";
import { uploadLearnFile } from "./upload";

export type PatternInitial = {
  id?: string; title: string; discipline: string; organization: string; officialUrl: string; steps: string[]; notes: string;
  fileName: string | null; filePath: string | null; fileShared: boolean; barnId: string;
};

// Add or change a pattern or test: the official link, the steps in your own words, and your own copy of the sheet (private).
export function PatternForm({ barns, initial }: { barns: Barn[]; initial?: PatternInitial }) {
  const id = useId();
  const router = useRouter();
  const [title, setTitle] = useState(initial?.title ?? "");
  const [discipline, setDiscipline] = useState(initial?.discipline ?? "barrel");
  const [org, setOrg] = useState(initial?.organization ?? "");
  const [url, setUrl] = useState(initial?.officialUrl ?? "");
  const [steps, setSteps] = useState((initial?.steps ?? []).join("\n"));
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [barn, setBarn] = useState(initial?.barnId ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [shared, setShared] = useState(initial?.fileShared ?? false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const parsed = parseSteps(steps);
  const orgInfo = orgByCode(org);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    let filePath = initial?.filePath ?? null;
    let fileName = initial?.fileName ?? null;
    if (file) {
      const up = await uploadLearnFile(file, file.name, "doc", "pattern");
      if ("error" in up) { setError(up.error); setBusy(false); return; }
      filePath = up.path;
      fileName = file.name;
    }
    const r = await savePattern({ id: initial?.id, title, discipline, organization: org, officialUrl: url, steps, notes, filePath, fileName, fileShared: shared, barnId: barn })
      .catch(() => ({ error: "The pattern didn't save. Try again." }));
    if ("href" in r && r.href) { router.push(r.href); router.refresh(); return; }
    setError(r.error ?? "The pattern didn't save. Try again.");
    setBusy(false);
  }

  return (
    <form onSubmit={submit} className="grid gap-5" aria-busy={busy}>
      <div className="field">
        <label htmlFor={`${id}-t`}>Name</label>
        <input id={`${id}-t`} className="input" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={LIMITS.title} required
          placeholder="For example: Training Level Test 1, or NRHA pattern 5" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="field">
          <label htmlFor={`${id}-d`}>Discipline</label>
          <select id={`${id}-d`} className="input" value={discipline} onChange={(e) => setDiscipline(e.target.value)}>
            {DISCIPLINES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor={`${id}-o`}>Who publishes the official version</label>
          <select id={`${id}-o`} className="input" value={org} onChange={(e) => { setOrg(e.target.value); const o = orgByCode(e.target.value); if (o && !url) setUrl(o.url); }}>
            <option value="">Nobody (my own exercise)</option>
            {ORGS.map((o) => <option key={o.code} value={o.code}>{o.name} ({o.code})</option>)}
          </select>
        </div>
      </div>
      <div className="field">
        <label htmlFor={`${id}-u`}>Link to the official page{org ? "" : " (optional)"}</label>
        <input id={`${id}-u`} type="url" inputMode="url" className="input" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" aria-describedby={`${id}-uh`} />
        <p id={`${id}-uh`} className="hint">
          We never copy official tests or patterns. Link to the page where the official version lives{orgInfo ? <> (for example, <a href={orgInfo.url} target="_blank" rel="noopener noreferrer">{orgInfo.code}</a>)</> : null}.
        </p>
      </div>
      <div className="field">
        <label htmlFor={`${id}-s`}>Steps, one per line, in your own words</label>
        <textarea id={`${id}-s`} rows={9} className="input resize-y py-3 leading-7" value={steps} onChange={(e) => setSteps(e.target.value)} required
          aria-describedby={`${id}-sh`} placeholder={"Enter at a working trot\nTrack left at the first corner\n…"} />
        <p id={`${id}-sh`} className="hint" aria-live="polite">
          {steps.trim() ? (parsed.error ?? `${parsed.steps.length} step${parsed.steps.length === 1 ? "" : "s"}. Practise mode shows and reads them one at a time.`) : "Practise mode shows and reads these one at a time."}
        </p>
      </div>
      <div className="field">
        <label htmlFor={`${id}-n`}>Notes (optional)</label>
        <textarea id={`${id}-n`} rows={3} className="input resize-y py-3" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={LIMITS.notes} />
      </div>
      <fieldset className="grid gap-3 rounded-[16px] border border-line bg-side p-4">
        <legend className="px-1 text-[16.5px] font-bold">Your copy of the sheet or diagram (optional)</legend>
        {initial?.fileName && !file && <p className="text-[15px]">Saved file: <span className="font-semibold long-text">{initial.fileName}</span>. Pick a new one to replace it.</p>}
        <label htmlFor={`${id}-f`} className="sr-only">PDF or picture of the pattern</label>
        <input id={`${id}-f`} type="file" accept={FILE_KINDS.doc.types.join(",")} className="input bg-card py-2.5"
          onChange={(e) => { const f = e.target.files?.[0] ?? null; const p = f ? fileProblem("doc", f) : null; setError(p); setFile(p ? null : f); }} />
        <p className="text-[14.5px] text-muted">Only you can open this file. Keep the official sheet you downloaded or bought here for your own practice.</p>
        <label className="flex min-h-12 cursor-pointer items-start gap-3">
          <input type="checkbox" checked={shared} onChange={(e) => setShared(e.target.checked)} className="mt-1 h-5 w-5 shrink-0 accent-[var(--color-teal)]" />
          <span><span className="block font-semibold">I drew this myself; others can see it</span>
            <span className="block text-[14.5px] text-muted">Leave this off for official sheets or anything copied from a rulebook.</span></span>
        </label>
      </fieldset>
      <ShareWith barns={barns} value={barn} onChange={setBarn} />
      {error && <p role="alert" className="error-box">{error}</p>}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" variant="primary" disabled={busy} className="w-full sm:w-auto">{busy ? "Saving…" : initial?.id ? "Save changes" : "Save pattern"}</Button>
        <Link href={initial?.id ? `/learn/patterns/${initial.id}` : "/learn/patterns"} className={buttonClass("ghost", "md", "w-full sm:w-auto")}>Cancel</Link>
      </div>
    </form>
  );
}
