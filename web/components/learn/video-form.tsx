"use client";
import { useRouter } from "next/navigation";
import { useActionState, useId, useRef, useState } from "react";
import { addVideoAction, editVideoAction, type LearnResult } from "@/app/(app)/learn/actions";
import { Field, FormNote, Select, TextArea, TextInput } from "@/components/care/fields";
import { Button } from "@/components/ui/button";
import { DISCIPLINES, LEVELS, LEVEL_LABEL, embedUrl, parseVideoUrl, type Level } from "@/lib/learn/video";

export type VideoFormValues = { id?: string; title: string; discipline: string | null; level: Level; tags: string[]; notes: string | null };

// Add a training video by link (YouTube or Vimeo), or change one you added. Shows the player as soon as the link reads.
export function VideoForm({ edit, onDone }: { edit?: VideoFormValues; onDone?: () => void }) {
  const router = useRouter();
  const id = useId();
  const [url, setUrl] = useState("");
  const form = useRef<HTMLFormElement>(null);
  const ref = edit ? null : parseVideoUrl(url);
  const [result, action, pending] = useActionState<LearnResult, FormData>(async (prev, fd) => {
    let r: LearnResult;
    try { r = await (edit ? editVideoAction(prev, fd) : addVideoAction(prev, fd)); } catch { r = { ok: false, message: "No signal, or the server didn't answer. Nothing was saved: try again." }; }
    if (r?.ok) {
      onDone?.();
      if (!edit && r.id) router.push(`/learn/videos/${r.id}`);
      else { form.current?.closest("dialog")?.close(); router.refresh(); }
    }
    return r;
  }, null);
  return (
    <form ref={form} action={action} className="grid gap-4">
      {edit ? <input type="hidden" name="id" value={edit.id} /> : (
        <Field label="YouTube or Vimeo link" htmlFor={`${id}-url`} hint="Copy the link from the Share button. We show the video from YouTube or Vimeo; nothing is uploaded.">
          <TextInput id={`${id}-url`} name="url" type="url" inputMode="url" required autoComplete="off" value={url} onChange={(e) => setUrl(e.target.value)}
            aria-describedby={`${id}-url-hint`} aria-invalid={url.length > 8 && !ref ? true : undefined} placeholder="https://www.youtube.com/watch?v=..." />
        </Field>
      )}
      {ref && (
        <div className="aspect-video overflow-hidden rounded-[12px] border border-line bg-soft">
          <iframe src={embedUrl(ref)} title="Video preview" className="h-full w-full" loading="lazy" allow="encrypted-media; picture-in-picture; fullscreen" referrerPolicy="strict-origin-when-cross-origin" />
        </div>
      )}
      {url.length > 8 && !ref && <p className="text-[14px] text-error">That doesn&apos;t look like a YouTube or Vimeo video link yet.</p>}
      <Field label="Title" htmlFor={`${id}-title`}>
        <TextInput id={`${id}-title`} name="title" required minLength={2} maxLength={140} defaultValue={edit?.title} />
      </Field>
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Discipline" htmlFor={`${id}-disc`}>
          <Select id={`${id}-disc`} name="discipline" defaultValue={edit?.discipline ?? ""}>
            <option value="">Any or general</option>
            {DISCIPLINES.map((d) => <option key={d} value={d}>{d}</option>)}
          </Select>
        </Field>
        <Field label="Level" htmlFor={`${id}-level`}>
          <Select id={`${id}-level`} name="level" defaultValue={edit?.level ?? "all"}>
            {LEVELS.map((l) => <option key={l} value={l}>{LEVEL_LABEL[l]}</option>)}
          </Select>
        </Field>
      </div>
      <Field label="Tags (optional)" htmlFor={`${id}-tags`} hint="Words people might search for, with commas: young horse, lead changes">
        <TextInput id={`${id}-tags`} name="tags" maxLength={400} defaultValue={edit?.tags.join(", ")} aria-describedby={`${id}-tags-hint`} />
      </Field>
      <Field label="Why it's good (optional)" htmlFor={`${id}-notes`}>
        <TextArea id={`${id}-notes`} name="notes" maxLength={1000} defaultValue={edit?.notes ?? ""} />
      </Field>
      <FormNote result={result} />
      <Button type="submit" variant="primary" disabled={pending} aria-busy={pending} className="justify-self-start">
        {pending ? "Saving…" : edit ? "Save changes" : "Add video"}
      </Button>
    </form>
  );
}
