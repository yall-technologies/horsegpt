"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { lessonDoneAction } from "@/app/(app)/learn/actions";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icons";

// "Mark done and go on": saves, then opens the next lesson (or the course page with the certificate).
export function LessonDone({ slug, lessonId, done, nextHref, last }: { slug: string; lessonId: string; done: boolean; nextHref: string; last: boolean }) {
  const router = useRouter();
  const [isDone, setDone] = useState(done);
  const [msg, setMsg] = useState<{ ok: boolean; message: string } | null>(null);
  const [pending, start] = useTransition();
  function mark(on: boolean, go: boolean) {
    setDone(on);
    start(async () => {
      const r = await lessonDoneAction(slug, lessonId, on).catch(() => ({ ok: false, message: "No signal. Nothing was saved: try again." }));
      setMsg(r);
      if (!r?.ok) { setDone(!on); return; }
      if (go) router.push(nextHref); else router.refresh();
    });
  }
  return (
    <div className="grid gap-2">
      {isDone ? (
        <div className="flex flex-wrap items-center gap-3">
          <p className="flex items-center gap-2 font-semibold text-ok"><Icon name="check" />Lesson done</p>
          <Button variant="primary" onClick={() => router.push(nextHref)}>{last ? "Finish the course" : "Next lesson"}</Button>
          <Button variant="ghost" size="sm" onClick={() => mark(false, false)} disabled={pending}>Mark not done</Button>
        </div>
      ) : (
        <Button variant="primary" icon="check" onClick={() => mark(true, true)} disabled={pending} aria-busy={pending} className="justify-self-start">
          {pending ? "Saving…" : last ? "Mark done and finish" : "Mark done and go on"}
        </Button>
      )}
      <p role="status" aria-live="polite" className={msg && !msg.ok ? "text-error" : "sr-only"}>{msg?.message ?? ""}</p>
    </div>
  );
}
