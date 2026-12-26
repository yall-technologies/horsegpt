"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { addHorsePhoto, sendPhoto } from "@features/my-horses";
import { Photo, Icon } from "@core/ui";

// The horse's photo spot. Owners and editors tap it (or "Add photo" / "Change photo") to pick or take a photo.
export function HorsePhoto({ url, name, animalId, canEdit }: { url: string | null; name: string; animalId: string | null; canEdit: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [shown, setShown] = useState<string | null>(url);
  const edit = canEdit && Boolean(animalId);

  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f || !animalId) return;
    setBusy(true); setErr(null);
    try {
      const sent = await sendPhoto(animalId, f);
      const kept = sent.ok ? await addHorsePhoto(animalId, sent.path, true) : sent;
      if (!kept.ok) { setErr(kept.error); return; }
      if (sent.ok) setShown(URL.createObjectURL(sent.file));
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  const box = "grid h-16 w-16 place-items-center overflow-hidden rounded-[14px] border border-line bg-card text-muted sm:h-20 sm:w-20 md:h-[168px] md:w-[168px] md:rounded-[16px]";
  const pic = shown
    ? <Photo src={shown} alt={`Photo of ${name}`} className="h-full w-full object-cover" />
    : <Icon name="image" size={28} />;
  return (
    <div className="grid shrink-0 justify-items-center gap-2">
      {edit ? (
        <button type="button" className={`${box} cursor-pointer`} onClick={() => input.current?.click()} disabled={busy}
          aria-label={shown ? `Change ${name}'s photo` : `Add a photo of ${name}`} data-testid="horse-photo-button">{pic}</button>
      ) : <div className={box} aria-hidden={!shown}>{pic}</div>}
      {edit && (
        <>
          <button type="button" onClick={() => input.current?.click()} disabled={busy}
            className="inline-flex min-h-12 items-center text-[14px] font-semibold underline">
            {busy ? "Uploading…" : shown ? "Change photo" : "Add photo"}
          </button>
          <input ref={input} type="file" accept="image/*" className="sr-only" onChange={pick} data-testid="horse-photo-input" tabIndex={-1} aria-hidden="true" />
        </>
      )}
      {err && <p role="alert" className="max-w-[168px] text-[14px] font-semibold text-error">{err}</p>}
    </div>
  );
}
