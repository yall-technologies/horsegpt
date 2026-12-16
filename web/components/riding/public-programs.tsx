"use client";
import { useState, useTransition } from "react";
import { copyPublicGoalAction } from "@/app/(app)/goals/actions";
import { Badge, Button } from "@/components/ui";
import { goalRule } from "@/lib/goals";
import type { PublicGoal } from "@/lib/data/riding";

// Programs other members shared. "Copy to my goals" makes your own copy (your own logs) and credits the author.
export function PublicPrograms({ rows, state, q }: { rows: PublicGoal[]; state: "ok" | "missing" | "error"; q: string }) {
  const [msg, setMsg] = useState<{ ok: boolean; message: string } | null>(null);
  const [busy, start] = useTransition();
  const copy = (id: string) => start(async () => setMsg(await copyPublicGoalAction(id)));
  return (
    <section aria-labelledby="pub-h" className="grid gap-3">
      <h2 id="pub-h">Public programs</h2>
      <p className="text-[16px] text-muted md:text-[15px]">Goals and training programs other members shared. Copy one and it becomes your own goal, with your own progress.</p>
      <form action="/goals" method="get" role="search" className="flex gap-2">
        <label htmlFor="pub-q" className="sr-only">Search public programs</label>
        <input id="pub-q" name="q" type="search" defaultValue={q} placeholder="Search, for example barrels or fitness" className="input min-w-0 flex-1" />
        <Button type="submit">Search</Button>
      </form>
      {msg && <p role={msg.ok ? "status" : "alert"} className={msg.ok ? "text-ok" : "error-box"}>{msg.message}</p>}
      {state === "error" ? <p role="alert" className="error-box">Public programs didn&apos;t load. It may be a weak signal. Reload to try again.</p>
        : state === "missing" ? <p className="rounded-[16px] border border-line bg-card p-4 text-muted">Public programs aren&apos;t switched on yet.</p>
        : rows.length === 0 ? <p className="rounded-[16px] border border-line bg-card p-4 text-muted">{q ? `No public programs match "${q}".` : "No one has shared a program yet. Share one of yours with Share publicly on a goal above."}</p>
        : (
          <ul className="grid gap-3 lg:grid-cols-2">
            {rows.map((g) => (
              <li key={g.id} className="grid content-start gap-2 rounded-[16px] border border-line bg-card p-4">
                <h3 className="text-[17.5px] long-text">{g.title}</h3>
                <p className="text-[15px] text-muted">{goalRule({ counts: g.counts, target: g.target, period: g.period })} · by {g.mine ? "you" : g.author_name ?? "a member"}
                  {g.copies > 0 ? ` · copied ${g.copies} ${g.copies === 1 ? "time" : "times"}` : ""}</p>
                {g.about && <p className="long-text">{g.about}</p>}
                {g.mine ? <Badge>Yours</Badge> : g.i_copied ? <Badge tone="ok">In your goals</Badge>
                  : <Button size="sm" variant="primary" icon="plus" disabled={busy} onClick={() => copy(g.id)} className="sm:justify-self-start">Copy to my goals</Button>}
              </li>
            ))}
          </ul>
        )}
    </section>
  );
}
