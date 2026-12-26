"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@core/ui";
import { setChat } from "../../actions/set-chat";

const NAME_MAX = 60;
/** A name only this member sees, such as "Farrier" for a person they know by their job. */
export function Nickname({ chat, now }: { chat: string; now: string | null }) {
  const router = useRouter();
  const [name, setName] = useState(now ?? "");
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, run] = useTransition();
  const save = () => run(async () => { const r = await setChat(chat, "nickname", name.trim()); setProblem(r.ok ? null : r.error); if (r.ok) router.refresh(); });
  return (
    <form onSubmit={(e) => { e.preventDefault(); save(); }} className="grid gap-2">
      <div className="field"><label htmlFor="nick">Your name for this chat</label>
        <div className="flex gap-2"><input id="nick" value={name} onChange={(e) => setName(e.target.value)} maxLength={NAME_MAX} placeholder="For example: Farrier" className="input min-w-0 flex-1" /><Button type="submit" disabled={busy || name.trim() === (now ?? "")}>Save</Button></div>
        <p className="hint">Only you see it. Leave it empty to go back to their own name.</p></div>
      {problem ? <p role="alert" className="error-box">{problem}</p> : null}
    </form>
  );
}
