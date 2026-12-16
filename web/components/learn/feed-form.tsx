"use client";
import { useRouter } from "next/navigation";
import { useActionState, useId, useRef } from "react";
import { addFeedAction, type LearnResult } from "@/app/(app)/learn/actions";
import { Field, FormNote, Select, TextInput } from "@/components/care/fields";
import { Button } from "@/components/ui/button";
import { DISCIPLINES } from "@/lib/learn/video";

// Add a public RSS/Atom feed. The server reads it once first, so a wrong address is caught right away.
export function FeedForm() {
  const router = useRouter();
  const id = useId();
  const form = useRef<HTMLFormElement>(null);
  const [result, action, pending] = useActionState<LearnResult, FormData>(async (prev, fd) => {
    let r: LearnResult;
    try { r = await addFeedAction(prev, fd); } catch { r = { ok: false, message: "No signal, or the server didn't answer. Nothing was saved." }; }
    if (r?.ok) { form.current?.reset(); router.refresh(); }
    return r;
  }, null);
  return (
    <form ref={form} action={action} className="grid gap-4">
      <Field label="Feed address" htmlFor={`${id}-url`} hint="The RSS or Atom address, for example https://example.com/feed">
        <TextInput id={`${id}-url`} name="url" type="url" inputMode="url" required autoComplete="off" aria-describedby={`${id}-url-hint`} />
      </Field>
      <div className="grid gap-4 md:grid-cols-3">
        <Field label="Name (optional)" htmlFor={`${id}-title`} hint="Leave empty to use the feed's own name.">
          <TextInput id={`${id}-title`} name="title" maxLength={120} aria-describedby={`${id}-title-hint`} />
        </Field>
        <Field label="Kind" htmlFor={`${id}-kind`}>
          <Select id={`${id}-kind`} name="kind" defaultValue="news">
            <option value="news">News site</option><option value="magazine">Magazine</option><option value="podcast">Podcast</option>
          </Select>
        </Field>
        <Field label="Discipline" htmlFor={`${id}-disc`}>
          <Select id={`${id}-disc`} name="discipline" defaultValue="">
            <option value="">All or general</option>
            {DISCIPLINES.map((d) => <option key={d} value={d}>{d}</option>)}
          </Select>
        </Field>
      </div>
      <FormNote result={result} />
      <Button type="submit" variant="primary" disabled={pending} aria-busy={pending} className="justify-self-start">{pending ? "Checking the feed…" : "Add source"}</Button>
    </form>
  );
}
