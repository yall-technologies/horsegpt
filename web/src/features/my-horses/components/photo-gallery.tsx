"use client";
import { startTransition, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Badge, Button, EmptyState, Photo } from "@core/ui";
import { addHorsePhoto } from "../actions/add-photo";
import { captionHorsePhoto } from "../actions/caption-photo";
import { mainHorsePhoto } from "../actions/main-photo";
import { removeHorsePhoto } from "../actions/remove-photo";
import { TEXT } from "../config/limits";
import type { PhotoDone } from "../domain/photo-words";
import { sendPhoto } from "../domain/send-photo";
import type { GalleryPhoto } from "../domain/gallery-photo";

type Props = { animalId: string; name: string; photos: GalleryPhoto[]; canEdit: boolean; canRemoveAll: boolean };

export function PhotoGallery({ animalId, name, photos, canEdit, canRemoveAll }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [busy, start] = useTransition();
  const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null);
  const [step, setStep] = useState("");

  // The words and the photos in their new order show up together, so no card moves under a finger after "done" is on the screen.
  const showWith = (words: { ok: boolean; text: string } | null) => startTransition(() => { router.refresh(); if (words) setSaid(words); });

  const run = (work: () => Promise<PhotoDone>, text: string) => start(async () => {
    setSaid(null);
    const r = await work();
    if (r.ok) showWith({ ok: true, text });
    else setSaid({ ok: false, text: r.error });
  });

  const pick = (files: File[]) => start(async () => {
    setSaid(null);
    let added = 0;
    for (const [i, file] of files.entries()) {
      setStep(`Adding photo ${i + 1} of ${files.length}…`);
      const sent = await sendPhoto(animalId, file);
      const kept = sent.ok ? await addHorsePhoto(animalId, sent.path, !photos.length && i === 0) : sent;
      if (!kept.ok) { setSaid({ ok: false, text: added ? `${added} added. ${kept.error}` : kept.error }); break; }
      added += 1;
    }
    setStep("");
    if (added) showWith(added === files.length ? { ok: true, text: added === 1 ? "Photo added." : `${added} photos added.` } : null);
  });

  return (
    <section aria-label={`Photos of ${name}`} className="grid gap-4" data-testid="photo-gallery">
      {canEdit && (
        <div>
          <Button type="button" variant="primary" icon="camera" disabled={busy} onClick={() => input.current?.click()} className="max-md:w-full">{step || "Add photos"}</Button>
          <input ref={input} type="file" accept="image/*" multiple className="sr-only" tabIndex={-1} aria-hidden="true" data-testid="gallery-input"
            onChange={(e) => { const files = Array.from(e.target.files ?? []); e.target.value = ""; if (files.length) pick(files); }} />
        </div>
      )}
      {said && <p role={said.ok ? "status" : "alert"} className={said.ok ? "notice" : "error-box"}>{said.text}</p>}
      {photos.length === 0 ? (
        <EmptyState icon="image" title="No photos yet" body={canEdit ? "Add the first one above. You can pick several at once." : "Photos this horse's people add show here."} />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {photos.map((p) => (
            <li key={p.path} className="grid content-start gap-2 rounded-[16px] border border-line bg-card p-3">
              {p.url ? (
                <a href={p.url} target="_blank" rel="noopener noreferrer" aria-label={`Open ${p.caption || `photo of ${name}`} full size`}>
                  <Photo src={p.url} alt={p.caption || `Photo of ${name}`} className="aspect-[4/3] w-full rounded-[12px] object-cover" />
                </a>
              ) : <p className="grid aspect-[4/3] place-items-center rounded-[12px] bg-side text-muted">This photo didn&rsquo;t load</p>}
              {p.main && <p><Badge tone="ok">Main photo</Badge></p>}
              {canEdit && p.id ? (
                <PhotoTools photo={p} id={p.id} busy={busy} canRemove={canRemoveAll || p.mine}
                  onMain={(id) => run(() => mainHorsePhoto(animalId, id), "That's the main photo now.")}
                  onCaption={(id, text) => run(() => captionHorsePhoto(id, text), "Caption saved.")}
                  onRemove={(id) => run(() => removeHorsePhoto(id), "Photo removed.")} />
              ) : p.caption && <p className="long-text">{p.caption}</p>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

type Tools = { photo: GalleryPhoto; id: string; busy: boolean; canRemove: boolean; onMain: (id: string) => void; onCaption: (id: string, text: string) => void; onRemove: (id: string) => void };

function PhotoTools({ photo: p, id, busy, canRemove, onMain, onCaption, onRemove }: Tools) {
  const [text, setText] = useState(p.caption ?? "");
  const [sure, setSure] = useState(false);
  return (
    <div className="grid gap-2">
      <label className="grid gap-1 text-[15px] font-semibold">Caption
        <input className="input min-h-12 font-normal" value={text} maxLength={TEXT.caption} onChange={(e) => setText(e.target.value)} />
      </label>
      <div className="flex flex-wrap gap-2">
        {text.trim() !== (p.caption ?? "") && <Button type="button" variant="primary" disabled={busy} onClick={() => onCaption(id, text)}>Save caption</Button>}
        {!p.main && <Button type="button" variant="secondary" disabled={busy} onClick={() => onMain(id)}>Make main</Button>}
        {canRemove && !sure && <Button type="button" variant="secondary" icon="trash" disabled={busy} onClick={() => setSure(true)}>Remove</Button>}
      </div>
      {sure && (
        <div role="group" aria-label="Remove this photo?" className="grid gap-2 rounded-[12px] bg-side p-3">
          <p>Remove this photo? It can&rsquo;t be brought back.</p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="danger" disabled={busy} onClick={() => onRemove(id)}>Yes, remove it</Button>
            <Button type="button" variant="secondary" onClick={() => setSure(false)}>Keep it</Button>
          </div>
        </div>
      )}
    </div>
  );
}
