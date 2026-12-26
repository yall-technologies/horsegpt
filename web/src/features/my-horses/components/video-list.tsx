"use client";
import Link from "next/link";
import { useActionState } from "react";
import { fmtDay } from "@/lib/care-dates";
import { Button, Icon } from "@core/ui";
import { tieVideo } from "../actions/tie-video";
import { videoPage, type HorseVideo } from "../domain/horse-video";
import type { StoryState } from "../domain/milestone";
import { LinkedVideo } from "./linked-video";
import { RemoveVideoLink } from "./remove-video-link";
import { ResultPicker, type ResultChoice } from "./result-picker";
import { Said } from "./said";

function One({ v, results, canEdit }: { v: HorseVideo; results: ResultChoice[]; canEdit: boolean }) {
  const [s, tie, busy] = useActionState<StoryState, FormData>(tieVideo, null);
  const on = results.find((r) => r.id === v.result_id);
  const line = [fmtDay(v.day), on?.label].filter(Boolean).join(" · ");
  return (
    <li className="rounded-[16px] border border-line bg-card">
      {v.link ? <LinkedVideo v={v} line={line} /> : <Link href={videoPage(v)} className="flex min-h-14 items-center gap-3 px-4 py-3 text-ink no-underline hover:text-ink">
        <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-[12px] bg-teal-soft text-teal"><Icon name="video" size={22} /></span>
        <span className="min-w-0"><span className="block font-semibold underline long-text">{v.what}</span><span className="block text-[15px] text-muted">{line}</span></span>
      </Link>}
      {(canEdit || v.mine) && (
        <details className="border-t border-line"><summary className="flex min-h-12 cursor-pointer items-center px-4 font-semibold" aria-label={`Change ${v.what}`}>Change</summary>
          <form action={tie} className="grid gap-3 p-4 pt-1 sm:grid-cols-[1fr_auto] sm:items-end">
            <input type="hidden" name="video" value={v.id} />{v.link && <input type="hidden" name="linked" value="1" />}<ResultPicker key={v.result_id} id={`result-${v.id}`} results={results} picked={v.result_id} />
            <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save result"}</Button>
          </form>
          {v.link && <RemoveVideoLink id={v.id} what={v.what} />}
          {v.mine && <p className="px-4 pb-3"><Link href={`/ride/${v.id}`} className="inline-flex min-h-11 items-center underline">Edit the ride or remove the video</Link></p>}
        </details>
      )}
      {s && <div className="px-4 pb-3"><Said s={s} /></div>}
    </li>
  );
}

/** A horse's videos. An uploaded one opens the video screen, where it plays and takes comments. A linked one plays right here. */
export const VideoList = ({ videos, results, canEdit }: { videos: HorseVideo[]; results: ResultChoice[]; canEdit: boolean }) =>
  <ul className="grid gap-3" data-testid="horse-videos">{videos.map((v) => <One key={v.id} v={v} results={results} canEdit={canEdit} />)}</ul>;
