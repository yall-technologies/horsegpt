"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Photo } from "@core/ui";
import { mediaAction } from "../actions/media-action";
import { lengthWords } from "../domain/media-words";

type Props = { horse: string; name: string; m: { id: string; kind: "photo" | "video"; seconds: number | null; state: string; url: string | null; caption: string | null };
  cover: boolean; canCover: boolean; canRemove: boolean };

// One photo or video in the grid: cover star, length for videos, "Processing" while a video isn't ready.
export function MediaTile({ horse, name, m, cover, canCover, canRemove }: Props) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const run = (tool: "cover" | "remove") => start(async () => { const r = await mediaAction({ tool, horse, media: m.id }); if (r.error) setErr(r.error); else router.refresh(); });
  return (
    <li className="grid gap-2 rounded-[14px] border border-line bg-card p-2">
      <div className="relative aspect-square overflow-hidden rounded-[10px] bg-soft">
        {m.state !== "ready" ? <p className="grid h-full place-items-center text-[15px] text-muted">{m.state === "failed" ? "Didn't process" : "Processing"}</p>
          : m.kind === "photo" ? (m.url && <Photo src={m.url} alt={m.caption ?? `Photo of ${name}`} className="h-full w-full object-cover" />)
          : (m.url && <video src={m.url} controls preload="metadata" className="h-full w-full object-cover" aria-label={m.caption ?? `Video of ${name}`} />)}
        {cover && <span className="absolute left-2 top-2 rounded-[8px] bg-card px-2 py-1 text-[13px] font-semibold">Cover photo</span>}
        {m.kind === "video" && m.seconds != null && <span className="absolute bottom-2 right-2 rounded-[8px] bg-card px-2 py-1 text-[13px] tabular-nums">{lengthWords(m.seconds)}</span>}
      </div>
      <div className="flex flex-wrap gap-2">
        {canCover && m.kind === "photo" && !cover && <button type="button" className="btn btn-secondary min-h-11" disabled={pending} onClick={() => run("cover")}>Make this the cover photo</button>}
        {canRemove && <button type="button" className="btn btn-secondary min-h-11" disabled={pending} onClick={() => run("remove")}>Take down</button>}
      </div>
      {err && <p role="alert" className="error-box">{err}</p>}
    </li>
  );
}
