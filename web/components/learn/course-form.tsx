"use client";
import { useActionState, useId } from "react";
import Link from "next/link";
import { Button, buttonClass } from "@/components/ui";
import { createCourse, type FormState } from "@/app/(app)/learn/actions";
import { LEVELS, LIMITS, TOPICS } from "@/lib/learn-core";
import type { Barn } from "@/lib/data/learn";
import { ShareWith } from "./share-with";

export function CourseForm({ barns }: { barns: Barn[] }) {
  const id = useId();
  const [state, action, pending] = useActionState<FormState, FormData>(createCourse, {});
  return (
    <form action={action} className="grid gap-5" aria-busy={pending}>
      <div className="field">
        <label htmlFor={`${id}-t`}>Course name</label>
        <input id={`${id}-t`} name="title" className="input" maxLength={LIMITS.title} required placeholder="For example: Getting ready for your first rodeo" />
      </div>
      <div className="field">
        <label htmlFor={`${id}-s`}>What it covers (optional)</label>
        <textarea id={`${id}-s`} name="summary" rows={2} className="input resize-y py-3" maxLength={LIMITS.summary} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="field">
          <label htmlFor={`${id}-topic`}>Topic</label>
          <select id={`${id}-topic`} name="topic" className="input" defaultValue="general">
            {TOPICS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor={`${id}-lvl`}>Level</label>
          <select id={`${id}-lvl`} name="level" className="input" defaultValue="beginner">
            {LEVELS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </div>
      </div>
      <ShareWith barns={barns} />
      <fieldset className="grid gap-3 rounded-[16px] border border-line bg-side p-4">
        <legend className="px-1 text-[16.5px] font-bold">First lesson (optional)</legend>
        <div className="field">
          <label htmlFor={`${id}-lt`}>Lesson name</label>
          <input id={`${id}-lt`} name="lesson_title" className="input bg-card" maxLength={LIMITS.lessonTitle} />
        </div>
        <div className="field">
          <label htmlFor={`${id}-lb`}>Lesson text</label>
          <textarea id={`${id}-lb`} name="lesson_body" rows={8} className="input resize-y bg-card py-3 leading-7" maxLength={LIMITS.lessonBody}
            aria-describedby={`${id}-lh`} />
          <p id={`${id}-lh`} className="hint">Write in your own words. Start a line with &ldquo;- &rdquo; for a list. You can add more lessons, audio, a video and quiz questions next.</p>
        </div>
      </fieldset>
      {state.error && <p role="alert" className="error-box">{state.error}</p>}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" variant="primary" disabled={pending} className="w-full sm:w-auto">{pending ? "Saving…" : "Save course"}</Button>
        <Link href="/learn" className={buttonClass("ghost", "md", "w-full sm:w-auto")}>Cancel</Link>
      </div>
    </form>
  );
}
