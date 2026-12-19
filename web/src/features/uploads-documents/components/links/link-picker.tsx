"use client";
import { useEffect, useId, useMemo, useState, useTransition } from "react";
import { loadLinkOptionsAction } from "../../actions/load-link-options-action";
import { saveLinksAction } from "../../actions/save-links-action";
import { KIND_WORD, type LinkRef } from "../../domain/links";
import { LIST } from "../../config/limits";

// "Link to": type to find your horses, farms or barns, businesses and other animals, tap to add as a chip, link several.
// Put it inside any form: it posts a hidden field (default name "links") holding the chosen items as JSON.
export function LinkPicker({ name = "links", initial = [], label = "Link to", hint = "Type a horse, farm, business or animal. You can pick more than one.", onChange }:
  { name?: string; initial?: LinkRef[]; label?: string; hint?: string; onChange?: (v: LinkRef[]) => void }) {
  const [picked, setPicked] = useState<LinkRef[]>(initial);
  const [options, setOptions] = useState<LinkRef[] | null>(null);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const id = useId();
  useEffect(() => { if (open && options === null) loadLinkOptionsAction().then(setOptions); }, [open, options]);
  const key = (r: LinkRef) => `${r.kind}:${r.id}`;
  const set = (v: LinkRef[]) => { setPicked(v); onChange?.(v); };
  const matches = useMemo(() => {
    const t = q.trim().toLowerCase();
    const taken = new Set(picked.map(key));
    return (options ?? []).filter((o) => !taken.has(key(o)) && (!t || `${o.label} ${o.sub ?? ""} ${KIND_WORD[o.kind]}`.toLowerCase().includes(t))).slice(0, LIST.pickerMatches);
  }, [options, q, picked]);
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input type="hidden" name={name} value={JSON.stringify(picked.map((p) => ({ kind: p.kind, id: p.id })))} />
      {picked.length > 0 && (
        <ul className="mb-2 flex flex-wrap gap-2" aria-label="Linked to">
          {picked.map((p) => (
            <li key={key(p)} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-teal bg-teal-soft pl-3 pr-1 font-medium">
              <span className="long-text"><span className="text-[13px] text-muted">{KIND_WORD[p.kind]}: </span>{p.label}</span>
              <button type="button" onClick={() => set(picked.filter((x) => key(x) !== key(p)))} aria-label={`Remove ${p.label}`} className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[20px] hover:bg-soft">×</button>
            </li>
          ))}
        </ul>
      )}
      <input id={id} type="search" value={q} autoComplete="off" placeholder="Start typing a name" aria-describedby={`${id}-hint`}
        className="input min-h-14 md:min-h-12 text-[16.5px] md:text-base"
        onFocus={() => setOpen(true)} onChange={(e) => { setQ(e.target.value); setOpen(true); }} />
      <p className="hint" id={`${id}-hint`}>{hint}</p>
      {open && (
        <div className="mt-1">
          {options === null ? <p className="text-muted">Looking…</p> : matches.length === 0 ? (
            <p className="text-muted">{options.length === 0 ? "You don't have any horses, farms, businesses or animals saved yet." : q ? "Nothing matches that." : "Everything is already picked."}</p>
          ) : (
            <ul className="grid gap-1 rounded-[12px] border border-line bg-card p-1" role="listbox" aria-label="Matches">
              {matches.map((m) => (
                <li key={key(m)} role="option" aria-selected={false}>
                  <button type="button" onClick={() => { set([...picked, m]); setQ(""); }} className="flex min-h-12 w-full items-center gap-3 rounded-[10px] px-3 text-left hover:bg-soft">
                    <span className="long-text min-w-0 flex-1 font-semibold">{m.label}{m.sub ? <span className="font-normal text-muted"> · {m.sub}</span> : null}</span>
                    <span className="text-[14px] text-muted">{KIND_WORD[m.kind]}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <button type="button" onClick={() => { setOpen(false); setQ(""); }} className="mt-1 min-h-11 font-semibold text-teal underline">Done</button>
        </div>
      )}
    </div>
  );
}

/** Chips that show what a record is linked to (read only). */
export function LinkChips({ links, empty }: { links: LinkRef[]; empty?: string }) {
  if (!links.length) return empty ? <span className="text-[14.5px] text-muted">{empty}</span> : null;
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="Linked to">
      {links.map((l) => <li key={`${l.kind}:${l.id}`} className="rounded-full border border-line bg-soft px-3 py-1 text-[14.5px]"><span className="text-muted">{KIND_WORD[l.kind]}: </span>{l.label}</li>)}
    </ul>
  );
}

/** Chips plus a "Change links" button that saves straight away. For records that already exist. */
export function LinkEditor({ source, sourceId, initial, path }: { source: string; sourceId: string; initial: LinkRef[]; path?: string }) {
  const [editing, setEditing] = useState(false);
  const [current, setCurrent] = useState<LinkRef[]>(initial);
  const [draft, setDraft] = useState<LinkRef[]>(initial);
  const [msg, setMsg] = useState<{ ok: boolean; message: string } | null>(null);
  const [pending, start] = useTransition();
  if (!editing) {
    return (
      <div className="grid gap-1">
        <LinkChips links={current} empty="Not linked to a horse, farm or business yet." />
        <button type="button" onClick={() => { setDraft(current); setMsg(null); setEditing(true); }} className="min-h-11 w-fit font-semibold text-teal underline">{current.length ? "Change links" : "Link to…"}</button>
        {msg && !msg.ok && <p role="status" className="text-error">{msg.message}</p>}
      </div>
    );
  }
  return (
    <div className="grid gap-2 rounded-[12px] border border-line p-3">
      <LinkPicker name="links-draft" initial={current} onChange={setDraft} />
      <div className="flex gap-2">
        <button type="button" disabled={pending} className="btn btn-primary min-h-12 rounded-[12px] bg-teal px-5 font-semibold text-white"
          onClick={() => start(async () => { const r = await saveLinksAction(source, sourceId, JSON.stringify(draft.map((d) => ({ kind: d.kind, id: d.id }))), path); setMsg(r); if (r.ok) { setCurrent(draft); setEditing(false); } })}>{pending ? "Saving…" : "Save links"}</button>
        <button type="button" onClick={() => setEditing(false)} className="min-h-12 px-4 font-semibold underline">Cancel</button>
      </div>
      {msg && !msg.ok && <p role="status" className="text-error">{msg.message}</p>}
    </div>
  );
}
