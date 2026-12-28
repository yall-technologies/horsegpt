"use client";
import { useId, useState, useTransition } from "react";
import { askedOrLost } from "@core/desk/lost";
import { Button } from "@core/ui/button";
import { draftStory } from "../actions/draft-story";

const STORY_MAX = 10000;

export function StoryBox({ project, value, canDraft }: { project: string; value: string | null; canDraft: boolean }) {
  const id = useId(), [story, setStory] = useState(value ?? ""), [problem, setProblem] = useState(""), [busy, start] = useTransition();
  const draft = () => start(async () => {
    const r = await askedOrLost(draftStory(project));
    setProblem(r.ok ? "" : r.error);
    if (r.ok) setStory(r.draft);
  });
  return (
    <div className="field grid gap-1">
      <label htmlFor={id}>Your story <span className="font-normal text-muted">(optional)</span></label>
      <textarea id={id} name="story" rows={8} maxLength={STORY_MAX} value={story} onChange={(e) => setStory(e.target.value)} className="input" />
      {canDraft && <><Button variant="secondary" size="sm" className="justify-self-start" disabled={busy} onClick={draft}>{busy ? "Writing…" : "Draft it from my lines"}</Button>
        <p className="text-[14.5px] text-muted">A draft replaces what&rsquo;s in the box. Read it and fix it, then save.</p></>}
      <p role="status" className="font-semibold empty:hidden">{problem}</p>
    </div>
  );
}
