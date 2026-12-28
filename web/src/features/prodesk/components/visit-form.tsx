"use client";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type FormEvent } from "react";
import type { Choice } from "@core/desk/choices";
import { PickField, TextField, TickField } from "@core/desk/fields";
import { Button } from "@core/ui/button";
import { cx } from "@core/ui/cx";
import { dollarsOf } from "../domain/money";
import type { Visit } from "../domain/types";
import { visitFields } from "../domain/visit-form";
import { NOTE_KEYS, type Answer, type Notes } from "../domain/visit-item";
import { deliver, dismiss } from "./offline/outbox";
import { VisitNotes } from "./visit-notes";

type Props = { page: string; member: string; visit: Visit | null; horses: Choice[]; horse?: string; day: string; stop: string | null; work: string[]; drafts: boolean };

/** One sheet. What is saved is kept on the phone first, so a barn with no signal loses nothing. */
export function VisitForm({ page, member, visit, horses, horse, day, stop, work, drafts }: Props) {
  const ids = useRef(new Map<string, string>()), router = useRouter();
  const [notes, setNotes] = useState<Notes>(() => Object.fromEntries(NOTE_KEYS.map((k) => [k, visit?.[k] ?? ""])) as Notes);
  const [said, setSaid] = useState<Answer | null>(null), [busy, start] = useTransition(), done = visit?.status === "finished";
  const save = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter), p = visitFields(form);
    if (typeof p === "string") return setSaid({ state: "refused", message: p });
    const name = horses.find((h) => h.code === p.horse_id)?.name ?? "a horse";
    // On a new sheet another horse or day is another visit, so writing the next one never replaces one still waiting.
    const key = `${p.horse_id}:${p.visited_on}`, id = visit?.id ?? ids.current.get(key) ?? crypto.randomUUID();
    ids.current.set(key, id);
    start(async () => {
      const a = await deliver(member, { kind: "visit", id, at: new Date().toISOString(), label: `Visit for ${name}`, page, visit: id, finish: form.get("finish") === "1", p });
      if (a.state === "refused") dismiss(id);
      setSaid(a);
      if (a.state === "ok" && !visit) router.replace(`/pro/visit?page=${page}&visit=${id}`);
    });
  };
  return (
    <form onSubmit={save} aria-busy={busy} className="grid gap-3">
      <input type="hidden" name="stop_id" value={visit?.stop_id ?? stop ?? ""} />
      <PickField name="horse_id" label="Horse" none="Pick the horse" choices={horses} required value={horse} />
      <TextField name="visited_on" label="Day" type="date" required value={visit?.visited_on ?? day} />
      {work.length > 0 && <fieldset className="grid gap-1"><legend className="label">Work done</legend><div className="grid sm:grid-cols-2">{work.map((w) => <TickField key={w} name="work" value={w} label={w} on={visit?.work.includes(w)} />)}</div></fieldset>}
      <VisitNotes notes={notes} onChange={setNotes} drafts={drafts} />
      <TextField name="charge" label="Price in dollars" money value={dollarsOf(visit?.charge_cents)} />
      <TextField name="next_on" label="Due back" type="date" hint="If you leave this empty when you finish, we count it from the horse's days between visits." value={visit?.next_on} />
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
