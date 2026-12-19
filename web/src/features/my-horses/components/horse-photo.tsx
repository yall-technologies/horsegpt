"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@core/supabase/client";
import { setHorsePhoto } from "../actions/set-horse-photo";
import { Photo, Icon } from "@core/ui";
import { ID_SUFFIX_CHARS } from "../domain/text-limits";
import { PHOTO_EDGE_PX, PHOTO_JPEG_QUALITY } from "../config/limits";
import { mbToBytes } from "../domain/bytes";

// Phone photos are big: shrink to 1600 px JPEG before sending (the photos bucket takes 5 MB a file).
async function shrink(f: File): Promise<File> {
  try {
    const bmp = await createImageBitmap(f);
    const k = Math.min(1, PHOTO_EDGE_PX / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", PHOTO_JPEG_QUALITY));
    return blob ? new File([blob], "horse.jpg", { type: "image/jpeg" }) : f;
  } catch {
    return f;
  }
}

// The horse's photo spot. Owners and editors tap it (or "Add photo" / "Change photo") to pick or take a photo.
export function HorsePhoto({ url, name, animalId, canEdit, maxMb }: { url: string | null; name: string; animalId: string | null; canEdit: boolean; maxMb: number }) {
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
    if (!f.type.startsWith("image/") && !/\.(jpe?g|png|webp|heic|heif)$/i.test(f.name)) { setErr("Pick a photo (JPG, PNG or HEIC)."); return; }
    setBusy(true); setErr(null);
    try {
      const small = await shrink(f);
      if (small.size > mbToBytes(maxMb)) { setErr(`That photo is over ${maxMb} MB. Pick a smaller one.`); return; }
      const sb = supabaseBrowser();
      const { data } = await sb.auth.getUser();
      if (!data.user) { setErr("Sign in again, then try once more."); return; }
      const path = `${data.user.id}/horses/${animalId}-${crypto.randomUUID().slice(0, ID_SUFFIX_CHARS)}.jpg`;
      const { error } = await sb.storage.from("photos").upload(path, small, { contentType: small.type || "image/jpeg", upsert: false });
      if (error) { setErr("The photo didn't upload. Check your signal and try again."); return; }
      const res = await setHorsePhoto(animalId, path);
      if (res.error) { setErr(res.error); return; }
      setShown(URL.createObjectURL(small));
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
