"use client";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type FormEvent } from "react";
import type { Choice } from "@core/desk/choices";
import { Button } from "@core/ui/button";
import { cx } from "@core/ui/cx";
import { fieldsOf, nextSheet, openSheet, pressedSave, settled, typedOn } from "../domain/sheet";
import type { Visit } from "../domain/types";
import { visitFields } from "../domain/visit-form";
import type { Answer } from "../domain/visit-item";
import { deliver, wasCleared } from "./offline/outbox";
import { useQueue } from "./offline/use-queue";
import { VisitBoxes } from "./visit-boxes";

type Props = { page: string; member: string; visit: Visit | null; horses: Choice[]; horse?: string; day: string; stop: string | null; work: string[]; drafts: boolean };

/** One sheet. What is saved is kept on the phone first, so a barn with no signal loses nothing; a sheet with words waiting opens with those words. */
export function VisitForm({ page, member, visit, horses, horse, day, stop, work, drafts }: Props) {
  const ids = useRef(new Map<string, string>()), router = useRouter(), { kept } = useQueue(member);
  const [said, setSaid] = useState<Answer | null>(null), [busy, start] = useTransition();
  const waiting = kept.find((i) => i.kind === "visit" && i.id === visit?.id), mine = waiting?.kind === "visit" ? waiting : null;
  const saved = visit && { at: visit.updated_at, fields: fieldsOf(visit) };
  const [was, setSheet] = useState(() => openSheet({ saved }));
  const sheet = nextSheet(was, { saved, waiting: mine && { at: mine.at, fields: mine.p }, cleared: (at) => visit !== null && wasCleared({ id: visit.id, at }) });
  if (sheet !== was) setSheet(sheet);
  const typed = () => setSheet(typedOn), done = visit?.status === "finished" || (mine?.finish === true && !mine.refused);
  const save = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter), p = visitFields(form);
    if (typeof p === "string") return setSaid({ state: "refused", message: p });
    const name = horses.find((h) => h.code === p.horse_id)?.name ?? "a horse", at = new Date().toISOString();
    // On a new sheet another horse or day is another visit, so writing the next one never replaces one still waiting.
    const key = `${p.horse_id}:${p.visited_on}`, id = visit?.id ?? ids.current.get(key) ?? crypto.randomUUID();
    ids.current.set(key, id);
    setSheet((s) => pressedSave(s, at, p, visit?.updated_at ?? null));
    start(async () => {
      const a = await deliver(member, { kind: "visit", id, at, label: `Visit for ${name}`, page, visit: id, finish: form.get("finish") === "1", p });
      setSaid(a);
      if (a.state === "ok") setSheet((s) => settled(s, at));
      if (a.state === "ok" && !visit) router.replace(`/pro/visit?page=${page}&visit=${id}`);
    });
  };
  return (
    <form onSubmit={save} onInput={typed} aria-busy={busy} className="grid gap-3">
      <input type="hidden" name="stop_id" value={visit?.stop_id ?? stop ?? ""} />
      <VisitBoxes key={sheet.turn} fields={sheet.fields} horses={horses} horse={horse} day={day} work={work} drafts={drafts} typed={typed} />
      <div className="flex flex-wrap gap-2">
        {done ? <Button type="submit" variant="primary" disabled={busy}>Save changes</Button> : <>
          <Button type="submit" name="finish" value="1" variant="primary" icon="check" disabled={busy}>Finish the visit</Button>
          <Button type="submit" name="finish" value="" disabled={busy}>Save as draft</Button>
        </>}
      </div>
      <p role={said?.state === "refused" ? "alert" : "status"} className={cx("rounded-[12px] border px-3 py-2 font-semibold empty:hidden", said?.state === "refused" ? "border-error-line bg-error-soft" : said?.state === "later" ? "border-gold-line bg-gold-soft" : "border-ok-line bg-ok-soft")}>{busy ? "Saving…" : said?.message}</p>
    </form>
  );
}
