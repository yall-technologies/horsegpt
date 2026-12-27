"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button, Photo } from "@core/ui";
import { saveIdPhoto } from "../actions/save-id-photo";
import { MARK, TEXT } from "../config/limits";
import type { GalleryPhoto } from "../domain/gallery-photo";
import { SIDES, type IdPhoto, type Mark, type Side } from "../domain/id-photo";
import type { StoryState } from "../domain/milestone";
import { MarkedPhoto } from "./marked-photo";
import { Said } from "./said";

type Props = { animalId: string; name: string; saved: IdPhoto[]; gallery: GalleryPhoto[]; kinds: string[]; most: number };

/** Pick a gallery photo for one side of the horse, then tap it to mark a scar, brand or whorl. */
export function IdPhotoEditor({ animalId, name, saved, gallery, kinds, most }: Props) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [side, setSide] = useState<Side>("left");
  const [photo, setPhoto] = useState<string | null>(saved.find((p) => p.side === "left")?.photo_id ?? null);
  const [marks, setMarks] = useState<Mark[]>(saved.find((p) => p.side === "left")?.marks ?? []);
  const [said, setSaid] = useState<StoryState>(null);
  const has = saved.some((p) => p.side === side);
  const url = gallery.find((g) => g.id === photo)?.url;

  const open = (next: Side) => { const p = saved.find((x) => x.side === next); setSide(next); setPhoto(p?.photo_id ?? null); setMarks(p?.marks ?? []); setSaid(null); };
  const add = (x: number, y: number) => setMarks((m) => (m.length < most ? [...m, { x: Math.round(x), y: Math.round(y), kind: kinds[0] ?? "Other", note: "" }] : m));
  const change = (i: number, part: Partial<Mark>) => setMarks((m) => m.map((x, n) => (n === i ? { ...x, ...part } : x)));
  const send = (id: string | null) => start(async () => {
    const r = await saveIdPhoto(animalId, side, id, marks);
    setSaid(r);
    if (r.ok) { if (!id) { setPhoto(null); setMarks([]); } router.refresh(); }
  });

  return (
    <div className="grid gap-4" data-testid="id-photo-editor">
      <div role="group" aria-label="Side of the horse" className="flex flex-wrap gap-2">
        {SIDES.map(([k, l]) => <Button key={k} type="button" variant={k === side ? "primary" : "secondary"} aria-pressed={k === side} disabled={busy} onClick={() => open(k)}>{l}</Button>)}
      </div>
      <fieldset className="grid gap-2">
        <legend className="mb-1 font-semibold">Photo</legend>
        <div className="flex gap-2 overflow-x-auto pb-1">
          {gallery.map((g, i) => g.id && g.url && (
            <label key={g.id} className="shrink-0 cursor-pointer rounded-[12px] border-[3px] border-transparent has-[:checked]:border-teal has-[:focus-visible]:outline-2">
              <input type="radio" name="id-photo" className="sr-only" checked={photo === g.id} onChange={() => { setPhoto(g.id); setMarks([]); setSaid(null); }} />
              <Photo src={g.url} alt={g.caption || `Photo ${i + 1} of ${name}`} className="h-24 w-24 rounded-[9px] object-cover" />
            </label>
          ))}
        </div>
      </fieldset>
      {url && (
        <>
          <p>Tap the photo where a mark is, or use Add a mark.</p>
          <MarkedPhoto url={url} alt={`${name}, ${SIDES.find(([k]) => k === side)?.[1].toLowerCase()}`} marks={marks} onTap={add} />
          <ol className="grid gap-3">
            {marks.map((m, i) => (
              <li key={i} className="grid gap-2 rounded-[14px] border border-line bg-card p-3 sm:grid-cols-2">
                <label className="grid gap-1 font-semibold">Mark {i + 1}
                  <select aria-label={`Mark ${i + 1}`} className="input min-h-12 font-normal" value={m.kind} onChange={(e) => change(i, { kind: e.target.value })}>{[...new Set([...kinds, m.kind])].map((k) => <option key={k}>{k}</option>)}</select></label>
                <label className="grid gap-1 font-semibold">Note {i + 1}<input className="input min-h-12 font-normal" value={m.note} maxLength={TEXT.markNote} onChange={(e) => change(i, { note: e.target.value })} /></label>
                <label className="grid gap-1">Across<input type="range" min={0} max={MARK.whole} step={MARK.step} value={m.x} onChange={(e) => change(i, { x: Number(e.target.value) })} className="min-h-11 accent-teal" /></label>
                <label className="grid gap-1">Down<input type="range" min={0} max={MARK.whole} step={MARK.step} value={m.y} onChange={(e) => change(i, { y: Number(e.target.value) })} className="min-h-11 accent-teal" /></label>
                <Button type="button" icon="trash" className="sm:justify-self-start" onClick={() => setMarks((all) => all.filter((_, n) => n !== i))}>Remove mark {i + 1}</Button>
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap gap-2">
            <Button type="button" icon="plus" disabled={marks.length >= most} onClick={() => add(MARK.middle, MARK.middle)}>Add a mark</Button>
            <Button type="button" variant="primary" disabled={busy} onClick={() => send(photo)}>{busy ? "Saving…" : "Save ID photo"}</Button>
            {has && <Button type="button" disabled={busy} onClick={() => send(null)}>Take this side off</Button>}
          </div>
        </>
      )}
      <Said s={said} />
    </div>
  );
}
