"use client";
import { useId } from "react";
import { uploadLearnFile } from "@/components/learn/upload";
import { FILE_KINDS, LIMITS } from "@/lib/learn-core";
import { QuickForm } from "./quick-form";
import { addHandout, editLesson } from "../actions/teach";
import type { Told } from "../domain/form";

const MINUTES_MAX = 120;
const NAME_MAX = 120;

/** Uploads the file picked in one box, puts where it landed in another field, then runs the action. */
function withUpload(action: (prev: Told, f: FormData) => Promise<Told>, box: string, into: string, kind: "audio" | "doc", area: "audio" | "pattern") {
  return async (prev: Told, form: FormData): Promise<Told> => {
    const file = form.get(box);
    form.delete(box);
    if (file instanceof File && file.name) {
      const up = await uploadLearnFile(file, file.name, kind, area);
      if ("error" in up) return { error: up.error };
      form.set(into, up.path);
    }
    return action(prev, form);
  };
}

type Lesson = { id: string; courseSlug: string; title: string; body: string; minutes: number; video: string; hasAudio: boolean };

export function LessonEditForm({ lesson }: { lesson: Lesson }) {
  const id = useId();
  return (
    <QuickForm action={withUpload(editLesson, "audio_file", "audio_path", "audio", "audio")} hidden={{ id: lesson.id, course_slug: lesson.courseSlug }} label="Save lesson" keep>
      <div className="grid gap-3 sm:grid-cols-[1fr_9rem]">
        <div className="field"><label htmlFor={`${id}-t`}>Lesson name</label>
          <input id={`${id}-t`} name="title" className="input" maxLength={LIMITS.lessonTitle} defaultValue={lesson.title} required /></div>
        <div className="field"><label htmlFor={`${id}-m`}>Minutes to read</label>
          <input id={`${id}-m`} name="minutes" type="number" inputMode="numeric" min={1} max={MINUTES_MAX} className="input" defaultValue={lesson.minutes} /></div>
      </div>
      <div className="field"><label htmlFor={`${id}-b`}>Lesson text</label>
        <textarea id={`${id}-b`} name="body" rows={12} maxLength={LIMITS.lessonBody} className="input resize-y py-3 leading-7" defaultValue={lesson.body} required /></div>
      <div className="field"><label htmlFor={`${id}-v`}>YouTube or Vimeo link (optional)</label>
        <input id={`${id}-v`} name="video_url" type="url" inputMode="url" className="input" defaultValue={lesson.video} /></div>
      <div className="field"><label htmlFor={`${id}-a`}>{lesson.hasAudio ? "New audio recording (replaces the one there)" : "Audio recording (optional)"}</label>
        <input id={`${id}-a`} name="audio_file" type="file" accept={FILE_KINDS.audio.types.join(",")} className="input py-2.5" /></div>
      {lesson.hasAudio && (
        <label className="flex min-h-11 items-center gap-3"><input type="checkbox" name="drop_audio" value="1" className="h-6 w-6 accent-[var(--color-teal)]" />Take the audio off this lesson</label>
      )}
    </QuickForm>
  );
}

export function HandoutForm({ lessonId }: { lessonId: string }) {
  const id = useId();
  return (
    <QuickForm action={withUpload(addHandout, "file", "file_path", "doc", "pattern")} hidden={{ lesson_id: lessonId }} label="Add file" busyLabel="Adding…" variant="secondary">
      <div className="field"><label htmlFor={`${id}-n`}>Name of the handout</label>
        <input id={`${id}-n`} name="title" className="input" maxLength={NAME_MAX} /></div>
      <div className="field"><label htmlFor={`${id}-f`}>PDF or picture</label>
        <input id={`${id}-f`} name="file" type="file" accept={FILE_KINDS.doc.types.join(",")} className="input py-2.5" required /></div>
    </QuickForm>
  );
}
