"use client";
import { useState } from "react";
import { Button } from "@core/ui";
import type { ChatCard } from "../../domain/types";

const TITLE_MAX = 200;
const LINE_MAX = 120;
const WORDS = {
  poll: { title: "Your question", example: "For example: Which day works for hauling?", line: "Choice", add: "Add a choice", send: "Send the question", least: 2 },
  checklist: { title: "What the list is for", example: "For example: Pack for Saturday", line: "Item", add: "Add an item", send: "Send the checklist", least: 1 },
} as const;

export function PollForm({ kind, max, onPick }: { kind: "poll" | "checklist"; max: number; onPick: (c: Partial<ChatCard>) => void }) {
  const w = WORDS[kind];
  const [title, setTitle] = useState("");
  const [lines, setLines] = useState(["", ""]);
  const [many, setMany] = useState(false);
  const full = lines.map((l) => l.trim()).filter(Boolean);
  return (
    <div className="grid gap-4">
      <div className="field"><label htmlFor="poll-t">{w.title}</label><input id="poll-t" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={TITLE_MAX} placeholder={w.example} className="input" /></div>
      {lines.map((l, i) => <div key={i} className="field"><label htmlFor={`poll-${i}`}>{w.line} {i + 1}</label><input id={`poll-${i}`} value={l} onChange={(e) => setLines(lines.with(i, e.target.value))} maxLength={LINE_MAX} className="input" /></div>)}
      {lines.length < max ? <Button size="sm" icon="plus" className="justify-self-start" onClick={() => setLines([...lines, ""])}>{w.add}</Button> : null}
      {kind === "poll" ? <label className="flex min-h-12 items-center gap-3"><input type="checkbox" checked={many} onChange={(e) => setMany(e.target.checked)} className="h-6 w-6 accent-[var(--color-teal)]" />People can pick more than one</label> : null}
      <Button variant="primary" disabled={!title.trim() || full.length < w.least} onClick={() => onPick({ kind, title: title.trim(), options: full, many })}>{w.send}</Button>
    </div>
  );
}
