"use client";
import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@core/supabase/client";
import { everywhereAction } from "../actions/everywhere-action";
import { shrinkImage } from "./shrink-image";

const BACKGROUND_PX = 1600;

// Use a photo of my own as this chat's background: shrunk on the phone, put in my folder of this chat, then set.
export function ThemePhotoButton({ threadId }: { threadId: string }) {
  const id = useId();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  function pick(f: File | undefined) {
    if (!f) return;
    start(async () => {
      setError(null);
      const sb = supabaseBrowser();
      const { data } = await sb.auth.getUser();
      if (!data.user) { setError("Sign in again, then try."); return; }
      const small = await shrinkImage(f, BACKGROUND_PX);
      const path = `${threadId}/${data.user.id}/background-${crypto.randomUUID()}.jpg`;
      const up = await sb.storage.from("dm-media").upload(path, small, { contentType: small.type || "image/jpeg" });
      if (up.error) { setError("The photo didn't upload. Check your signal and try again."); return; }
      const form = new FormData();
      form.set("tool", "theme"); form.set("thread", threadId); form.set("photo", path);
      await everywhereAction(form);
      router.refresh();
    });
  }
  return (
    <div className="grid gap-1">
      <label htmlFor={id} className="inline-flex min-h-12 cursor-pointer items-center font-semibold underline">{busy ? "Setting your photo…" : "Use my own photo"}</label>
      <input id={id} type="file" accept="image/*" className="sr-only" disabled={busy} onChange={(e) => pick(e.target.files?.[0])} />
      {error && <p role="alert" className="text-[14.5px]">{error}</p>}
    </div>
  );
}
