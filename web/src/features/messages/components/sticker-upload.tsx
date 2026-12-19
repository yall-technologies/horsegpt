"use client";
import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@core/supabase/client";
import { stickerAddAction } from "../actions/sticker-add-action";

// Admins: pick a picture and name it; it goes to stickers/<pack>/ and joins the pack.
export function StickerUpload({ packId }: { packId: string }) {
  const id = useId();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function onSubmit(form: HTMLFormElement) {
    const file = (form.elements.namedItem("picture") as HTMLInputElement | null)?.files?.[0];
    const label = String(new FormData(form).get("label") ?? "").trim();
    if (!file || !label) { setError("Pick a picture and give it a name."); return; }
    setBusy(true); setError(null);
    const path = `${packId}/${crypto.randomUUID()}-${file.name.replace(/[^\w.-]/g, "_")}`;
    const up = await supabaseBrowser().storage.from("stickers").upload(path, file, { contentType: file.type || undefined });
    const r = up.error ? { error: "The picture didn't upload. Use a PNG, WebP, GIF or JPEG under 5 MB." } : await stickerAddAction({ pack: packId, path, label });
    setBusy(false);
    if (r.error) { setError(r.error); return; }
    form.reset();
    router.refresh();
  }
  return (
    <form onSubmit={(e) => { e.preventDefault(); void onSubmit(e.currentTarget); }} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
      {error && <p role="alert" className="error-box sm:col-span-3">{error}</p>}
      <label htmlFor={`${id}-pic`} className="grid gap-1 font-semibold">Picture
        <input id={`${id}-pic`} name="picture" type="file" accept="image/png,image/webp,image/gif,image/jpeg" className="min-h-12 font-normal" />
      </label>
      <label className="grid gap-1 font-semibold">Name
        <input name="label" maxLength={60} className="input min-h-12 font-normal" placeholder="Hay, Good ride…" />
      </label>
      <button type="submit" disabled={busy} className="btn btn-primary min-h-12">{busy ? "Adding…" : "Add sticker"}</button>
    </form>
  );
}
