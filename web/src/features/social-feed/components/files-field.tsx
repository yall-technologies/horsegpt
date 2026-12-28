"use client";
import Image from "next/image";
import { CROP_LABEL, type CropShape } from "@features/uploads-documents";
import { buttonClass } from "@core/ui/button";
import { cx } from "@core/ui/cx";
import { Icon } from "@core/ui/icons";
import { LOOKS, type Look } from "../domain/photo-look";
import type { PostFile, usePostFiles } from "./use-post-files";

const ALT_MAX = 300, CAPTION_MAX = 200;
const STATE = { sending: "Sending…", failed: "Didn't upload" } as const;

function FileTile({ f, busy, on }: { f: PostFile; busy: boolean; on: ReturnType<typeof usePostFiles> }) {
  return (
    <li className="relative overflow-hidden rounded-[12px] border border-line bg-soft">
      <div className="relative aspect-[4/3]">
        {f.url && (f.video ? <video src={f.url} muted className="h-full w-full object-cover" aria-label={f.name} /> : <Image src={f.url} alt={f.name} fill unoptimized sizes="200px" className="object-cover" />)}
      </div>
      <p className={cx("px-2 py-1 text-[13px] font-semibold", f.state === "failed" ? "bg-error-soft text-error" : "bg-card")}>{f.state === "ready" ? (f.video ? "Video" : "Photo") : STATE[f.state]}</p>
      {!busy && (
        <>
          <div className="grid gap-1 bg-card px-2 pb-2">
            <input value={f.alt} onChange={(e) => on.say(f.key, { alt: e.target.value })} maxLength={ALT_MAX} aria-label={`Describe ${f.name} for people who can't see it`} placeholder="What it shows (optional)" className="input min-h-12 text-[15px]" />
            <input value={f.caption} onChange={(e) => on.say(f.key, { caption: e.target.value })} maxLength={CAPTION_MAX} aria-label={`Words under ${f.name}`} placeholder="Words under it (optional)" className="input min-h-12 text-[15px]" />
            {f.file && !f.video && (
              <div className="flex flex-wrap gap-1">
                <button type="button" onClick={() => void on.edit(f.key, "rotate")} className="min-h-12 rounded-[10px] border border-line px-3 text-[14.5px] font-semibold">Rotate</button>
                <select aria-label={`Crop ${f.name}`} value={f.shape} onChange={(e) => void on.edit(f.key, { shape: e.target.value as CropShape })} className="input min-h-12 w-auto text-[14.5px]">
                  {(Object.keys(CROP_LABEL) as CropShape[]).map((k) => <option key={k} value={k}>{k === "original" ? "Crop: none" : `Crop: ${CROP_LABEL[k]}`}</option>)}
                </select>
                <select aria-label={`Look of ${f.name}`} value={f.look} onChange={(e) => void on.edit(f.key, { look: e.target.value as Look })} className="input min-h-12 w-auto text-[14.5px]">{LOOKS.map((l) => <option key={l.key} value={l.key}>{`Look: ${l.label.toLowerCase()}`}</option>)}</select>
              </div>
            )}
          </div>
          <button type="button" onClick={() => on.remove(f.key)} aria-label={`Remove ${f.name}`} className="absolute right-1 top-1 grid h-12 w-12 place-items-center rounded-full bg-card/95 text-ink"><Icon name="close" size={20} /></button>
        </>
      )}
    </li>
  );
}

/** Photos and videos on a post: add, describe, turn, crop, take off. */
export function FilesField({ on, most, busy }: { on: ReturnType<typeof usePostFiles>; most: number; busy: boolean }) {
  return (
    <section aria-labelledby="files-h" className="grid gap-2">
      <h2 id="files-h" className="text-[16.5px]">Photos and video</h2>
      {on.files.length > 0 && <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">{on.files.map((f) => <FileTile key={f.key} f={f} busy={busy} on={on} />)}</ul>}
      {on.files.length < most && (
        <label className={buttonClass("secondary", "md", "cursor-pointer justify-self-start")}>
          <Icon name="photo" size={20} />Add photos or video
          <input type="file" accept="image/*,video/*" multiple className="sr-only" disabled={busy} onChange={(e) => { on.add(e.target.files); e.target.value = ""; }} />
        </label>
      )}
      {on.problem && <p role="alert" className="error-box">{on.problem}</p>}
      <p className="hint text-[14.5px] text-muted">Up to {most}. Big videos take longer on a weak signal.</p>
    </section>
  );
}
