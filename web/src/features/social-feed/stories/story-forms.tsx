"use client";
import { useActionState, useState } from "react";
import { supabaseBrowser } from "@core/supabase/client";
import { Button, cx } from "@core/ui";
import { MB, CAP_FILE_NAME } from "../config/caps";
import { createStoryAction, highlightAction, type StoryState } from "./story-actions";

const KINDS = ["image/jpeg", "image/png", "image/webp", "video/mp4", "video/quicktime", "video/webm"];
function Said({ s, done }: { s: StoryState; done: string }) {
  return <p role={s.error ? "alert" : "status"} className={cx("text-[14.5px] empty:hidden", s.error ? "text-error" : "font-semibold text-ok")}>{s.error ?? (s.done ? done : "")}</p>;
}

// Pick a photo or video (it uploads from the phone to your own folder), add a caption, share.
export function StoryMaker({ userId, maxMb }: { userId: string; maxMb: number }) {
  const [s, action, pending] = useActionState<StoryState, FormData>(createStoryAction, {});
  const [path, setPath] = useState("");
  const [kind, setKind] = useState<"photo" | "video">("photo");
  const [msg, setMsg] = useState<string | null>(null);
  async function pick(file: File) {
    setMsg(null);
    if (!KINDS.includes(file.type)) return setMsg("Use a photo (JPG, PNG, WebP) or a video (MP4, MOV, WebM).");
    if (file.size > maxMb * MB) return setMsg(`Files can be up to ${maxMb} MB.`);
    setMsg("Uploading…");
    const p = `${userId}/stories/${crypto.randomUUID()}-${file.name.replace(/[^\w.-]+/g, "_").slice(-CAP_FILE_NAME)}`;
    const { error } = await supabaseBrowser().storage.from("post-media").upload(p, file, { contentType: file.type });
    if (error) return setMsg("It didn't upload. Check your signal and try again.");
    setPath(p);
    setKind(file.type.startsWith("video/") ? "video" : "photo");
    setMsg("Ready to share.");
  }
  return (
    <form action={action} className="grid gap-4" aria-label="New story">
      <input type="hidden" name="media_path" value={path} />
      <input type="hidden" name="media_kind" value={kind} />
      <label className="grid gap-1"><span className="font-semibold">Photo or video</span>
        <input type="file" accept={KINDS.join(",")} capture="environment" className="min-h-12" onChange={(e) => e.target.files?.[0] && pick(e.target.files[0])} /></label>
      <p aria-live="polite" className="text-[14.5px] text-muted empty:hidden">{msg ?? ""}</p>
      <label className="grid gap-1"><span className="font-semibold">Caption (optional)</span>
        <input name="caption" maxLength={500} className="input" /></label>
      <label className="grid gap-1"><span className="font-semibold">Who sees it</span>
        <select name="audience" defaultValue="public" className="input">
          <option value="public">Public</option><option value="members">Members</option><option value="followers">My followers</option>
        </select></label>
      <Button type="submit" variant="primary" disabled={pending || !path} className="justify-self-start">{pending ? "Sharing…" : "Share story"}</Button>
      <Said s={s} done="Shared." />
    </form>
  );
}

export function HighlightForm({ storyId }: { storyId: string }) {
  const [s, action, pending] = useActionState<StoryState, FormData>(highlightAction, {});
  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="story" value={storyId} />
      <label className="grid gap-1 text-[14.5px]"><span className="font-semibold">Keep in a highlight</span>
        <input name="title" required maxLength={40} className="input" placeholder="Futurity" /></label>
      <Button type="submit" size="sm" disabled={pending}>{pending ? "Saving…" : "Keep"}</Button>
      <Said s={s} done="Kept." />
    </form>
  );
}
