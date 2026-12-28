"use client";
import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { Field, TextArea } from "@/components/care/fields";
import { Button } from "@core/ui/button";
import { clock } from "../../domain/kinds";
import type { FrameAnswer } from "../../domain/run-notes";
import { extractFrames } from "../media";

const QUESTION_MAX = 500;

/** Asks the AI about the paused picture. Only that one still picture is sent. */
export function AskFrame({ logId, videoUrl, atMs, onPause }: { logId: string; videoUrl: string; atMs: number; onPause: () => void }) {
  const id = useId();
  const router = useRouter();
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reply, setReply] = useState<{ atMs: number; answer: FrameAnswer } | null>(null);

  async function ask() {
    onPause();
    setBusy(true); setError(null); setReply(null);
    try {
      const [picture] = await extractFrames(videoUrl, [atMs]).catch(() => { throw new Error("That picture couldn't be taken from the video. Try another moment."); });
      if (!picture) throw new Error("That picture couldn't be taken from the video. Try another moment.");
      const res = await fetch("/api/vision/run", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ log: logId, task: "frame", question: question.trim(), pictures: [{ data: picture.data, atMs: picture.atMs ?? atMs }] }) })
        .catch(() => { throw new Error("No signal. Your question is still here: try again when you have signal."); });
      const data = (await res.json().catch(() => ({}))) as { answer?: FrameAnswer; error?: string };
      if (!res.ok || !data.answer) throw new Error(data.error ?? "The AI didn't answer. Try again in a minute.");
      setReply({ atMs, answer: data.answer });
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-3">
      <Field label={`Your question about the picture at ${clock(atMs)}`} htmlFor={`${id}-q`}>
        <TextArea id={`${id}-q`} value={question} maxLength={QUESTION_MAX} onChange={(e) => setQuestion(e.target.value)} onFocus={onPause} />
      </Field>
      <div><Button size="sm" variant="primary" disabled={busy || !question.trim()} onClick={() => void ask()}>{busy ? "Looking at the picture…" : "Ask about this picture"}</Button></div>
      <div aria-live="polite" className="grid gap-2">
        {busy && <p className="text-[15px]">This can take up to a minute.</p>}
        {reply && (
          <div className="grid gap-2 rounded-[14px] border border-line bg-side p-3">
            <p className="text-[14px] text-muted">About the picture at {clock(reply.atMs)}</p>
            <p className="long-text">{reply.answer.answer}</p>
            {reply.answer.better_picture && <p className="long-text text-[15px]">For a better picture: {reply.answer.better_picture}</p>}
            <p className="text-[14px] text-muted">AI can be wrong. It is not a vet or a coach.</p>
          </div>
        )}
      </div>
      {error && <p role="alert" className="rounded-[12px] border border-error-line bg-error-soft px-3 py-2">{error}</p>}
    </div>
  );
}
