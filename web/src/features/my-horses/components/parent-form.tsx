"use client";
import { useActionState, useState, useTransition } from "react";
import { pathLabel } from "@/lib/registry-words";
import { Button } from "@core/ui";
import { findParent } from "../actions/find-parent";
import { saveParent } from "../actions/save-parent";
import { PEDIGREE } from "../config/limits";
import { generation } from "../domain/pedigree";
import type { StoryState } from "../domain/milestone";
import type { ParentHit } from "../domain/parent-choice";
import { Said } from "./said";

const PATHS = Array.from({ length: PEDIGREE.stored }, (_, i) => generation(i + 1)).flat();

/** Fill in one ancestor: find the horse and tie it, or save the name alone. */
export function ParentForm({ animalId, names }: { animalId: string; names: Record<string, string> }) {
  const [s, save, saving] = useActionState<StoryState, FormData>(saveParent, null);
  const [path, setPath] = useState("S");
  const [name, setName] = useState("");
  const [found, setFound] = useState<{ hits: ParentHit[]; problem: string | null } | null>(null);
  const [looking, look] = useTransition();
  const find = () => look(async () => {
    try { setFound(await findParent(name)); } catch { setFound({ hits: [], problem: "No signal: the search didn’t run." }); }
  });
  const hidden = <><input type="hidden" name="animal" value={animalId} /><input type="hidden" name="path" value={path} /></>;
  return (
    <div className="grid gap-3" data-testid="parent-form">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="field"><label htmlFor="which-parent">Which ancestor?</label>
          <select id="which-parent" className="input min-h-12" value={path} onChange={(e) => { setPath(e.target.value); setFound(null); }}>
            {PATHS.map((p) => <option key={p} value={p}>{pathLabel(p)}{names[p] ? `: ${names[p]}` : ""}</option>)}
          </select></div>
        <div className="field"><label htmlFor="parent-name">Registered name</label>
          <input id="parent-name" className="input min-h-12" autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); find(); } }} /></div>
      </div>
      <Button variant="primary" onClick={find} disabled={looking || !name.trim()}>{looking ? "Looking…" : "Find this horse"}</Button>
      <div aria-live="polite" className="grid gap-2">
        {found?.problem && <p role="alert" className="error-box">{found.problem}</p>}
        {found && !found.hits.length && !found.problem && <p>No horse by that name yet. You can still save the name.</p>}
        {found && found.hits.length > 0 && (
          <ul className="grid gap-2" aria-label="Horses found">
            {found.hits.map((h) => (
              <li key={h.ref}><form action={save}>{hidden}<input type="hidden" name="ref" value={h.ref} /><input type="hidden" name="name" value={h.name} />
                <button type="submit" disabled={saving} className="flex min-h-14 w-full flex-col justify-center rounded-[14px] border-[1.5px] border-line bg-card px-4 py-2 text-left hover:bg-soft"><span className="font-semibold long-text">{h.name}</span><span className="text-[15px] text-muted">{h.line}</span></button></form></li>
            ))}
          </ul>
        )}
        {found && name.trim() && <form action={save}>{hidden}<input type="hidden" name="name" value={name} /><Button type="submit" disabled={saving}>Save only the name</Button></form>}
      </div>
      <Said s={s} />
    </div>
  );
}
