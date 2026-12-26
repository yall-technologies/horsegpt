"use client";
import { useState, useTransition } from "react";
import { Button } from "@core/ui";
import { editMessage } from "../../actions/edit-message";
import type { ChatMessage } from "../../domain/types";

export function EditBox({ m, max, onDone }: { m: ChatMessage; max: number; onDone: () => void }) {
  const [text, setText] = useState(m.body ?? "");
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, run] = useTransition();
  const save = () => run(async () => { const r = await editMessage(m.id, text.trim()); if (r.ok) onDone(); else setProblem(r.error); });
  return (
    <div className="grid w-full max-w-[75%] gap-2 rounded-[16px] border border-teal bg-card p-3">
      <label htmlFor={`e-${m.id}`} className="text-[14.5px] font-semibold">Change your message</label>
      <textarea id={`e-${m.id}`} value={text} onChange={(e) => setText(e.target.value)} maxLength={max} rows={3} autoFocus className="input" />
      {problem ? <p role="alert" className="error-box">{problem}</p> : null}
      <div className="flex gap-2"><Button size="sm" variant="primary" disabled={busy || !text.trim() || text === m.body} onClick={save}>Save</Button><Button size="sm" onClick={onDone}>Cancel</Button></div>
    </div>
  );
}
