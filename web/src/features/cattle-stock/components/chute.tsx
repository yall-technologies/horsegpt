"use client";
import Link from "next/link";
import { useId, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent } from "react";
import { Button } from "@core/ui/button";
import { Field, TextInput } from "@/components/care/fields";
import { logWeightAction } from "../actions/log-weight";
import { WIDE } from "../config/limits";
import { say, type FormResult } from "../domain/form";
import { usePhoneMember } from "./phone-member";
import { StockForm } from "./stock-form";

type Beast = { id: string; tag: string; name: string | null; official: string | null };
type Line = { id: string; tag: string; lb: number; score: string };
const keyFor = (who: string) => `horsegpt-stock-chute:${who}`;
const CHANGED = "stock-chute";
const BIG = "w-full !min-h-16 !text-[28px] num";
const NONE = "No animal has the tag";
const plain = (s: string) => s.replace(/\s/g, "").toLowerCase();

// Each member has their own list, so the next one signed in on this phone never sees or saves it.
const memory = new Map<string, string>();
const read = (who: string) => { try { return memory.get(who) ?? sessionStorage.getItem(keyFor(who)) ?? ""; } catch { return memory.get(who) ?? ""; } };
const subscribe = (fn: () => void) => { window.addEventListener(CHANGED, fn); return () => window.removeEventListener(CHANGED, fn); };
const parse = (raw: string): Line[] => { try { const v: unknown = JSON.parse(raw || "[]"); return Array.isArray(v) ? (v as Line[]) : []; } catch { return []; } };
const isEnter = (e: KeyboardEvent) => { if (e.key !== "Enter") return false; e.preventDefault(); return true; };
function write(who: string, list: Line[]) {
  const raw = list.length ? JSON.stringify(list) : "";
  memory.set(who, raw);
  try { if (raw) sessionStorage.setItem(keyFor(who), raw); else sessionStorage.removeItem(keyFor(who)); } catch { /* No room: the list stays while this page is open. */ }
  window.dispatchEvent(new Event(CHANGED));
}
/** The animals weighed and not saved yet. It survives a reload of the page. */
function useChuteList(who: string) {
  const raw = useSyncExternalStore(subscribe, () => read(who), () => "");
  return useMemo(() => parse(raw), [raw]);
}

/** One animal at a time: tag, weight, Enter. An ear tag wand types into the tag box and presses Enter. */
export function Chute({ animals, today, offline }: { animals: Beast[]; today: string; offline: boolean }) {
  const id = useId();
  const who = usePhoneMember() ?? "";
  const list = useChuteList(who);
  const tagBox = useRef<HTMLInputElement>(null), lbBox = useRef<HTMLInputElement>(null), sent = useRef<Line[]>([]);
  const [tag, setTag] = useState(""), [lb, setLb] = useState(""), [score, setScore] = useState(""), [problem, setProblem] = useState("");
  const [found, setFound] = useState<Beast[]>([]);
  const one = found.length === 1 ? found[0] : undefined;
  const pick = (a: Beast) => { setFound([a]); setProblem(""); lbBox.current?.focus(); };
  const look = (move: boolean) => {
    const need = plain(tag);
    if (!need) return;
    const byTag = animals.filter((a) => plain(a.tag) === need);
    const hits = byTag.length ? byTag : animals.filter((a) => a.official && plain(a.official) === need);
    setFound(hits);
    setProblem(hits.length ? "" : `${NONE} ${tag.trim()}.`);
    if (hits.length === 1 && move) lbBox.current?.focus();
  };
  const add = () => {
    const pounds = Math.round(Number(lb)), s = Number(score);
    if (!one) return setProblem("Type the tag first and press Enter.");
    if (!(pounds >= 1 && pounds <= WIDE.weight)) return setProblem(`Weight is in pounds, 1 to ${WIDE.weight.toLocaleString("en-US")}.`);
    if (score && !(s >= WIDE.scoreLow && s <= WIDE.scoreHigh)) return setProblem(`Body score runs from ${WIDE.scoreLow} to ${WIDE.scoreHigh}.`);
    write(who, [{ id: one.id, tag: one.tag, lb: pounds, score }, ...list.filter((l) => l.id !== one.id)]);
    setTag(""); setLb(""); setScore(""); setFound([]); setProblem("");
    tagBox.current?.focus();
  };
  const save = async (prev: FormResult, f: FormData) => {
    if (!list.length) return say(false, "Weigh at least one animal first.");
    sent.current = list;
    return logWeightAction(prev, f);
  };
  const done = () => write(who, parse(read(who)).filter((l) => !sent.current.some((s) => s.id === l.id && s.lb === l.lb && s.score === l.score)));
  return (
    <div className="grid gap-4">
      <Field label="Tag or ear tag number" htmlFor={`${id}-tag`}>
        <TextInput ref={tagBox} id={`${id}-tag`} autoFocus value={tag} onChange={(e) => { setTag(e.target.value); setFound([]); setProblem(""); }} onKeyDown={(e) => { if (isEnter(e)) look(true); }} onBlur={() => { if (!found.length) look(false); }} autoComplete="off" enterKeyHint="next" className={BIG} />
      </Field>
      {problem && <p role="alert" className="rounded-[12px] border border-error-line bg-error-soft px-3 py-2 font-semibold">{problem} {problem.startsWith(NONE) && <Link href="/stock/new" className="underline">Add an animal</Link>}</p>}
      {found.length > 1 && (
        <div className="flex flex-wrap items-center gap-2"><p>More than one animal has that tag:</p>{found.map((a) => <Button key={a.id} size="sm" onClick={() => pick(a)}>{a.name ?? a.official ?? `Tag ${a.tag}`}</Button>)}</div>
      )}
      {one && <p role="status" className="text-[17px] font-semibold">Tag {one.tag}{one.name ? `, ${one.name}` : ""}</p>}
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="Weight (lb)" htmlFor={`${id}-lb`}><TextInput ref={lbBox} id={`${id}-lb`} value={lb} onChange={(e) => setLb(e.target.value)} onKeyDown={(e) => { if (isEnter(e)) add(); }} inputMode="numeric" autoComplete="off" enterKeyHint="next" className={BIG} /></Field>
        <Field label="Body score (optional)" htmlFor={`${id}-bs`} hint={`${WIDE.scoreLow} to ${WIDE.scoreHigh}`}><TextInput id={`${id}-bs`} value={score} onChange={(e) => setScore(e.target.value)} onKeyDown={(e) => { if (isEnter(e)) add(); }} inputMode="decimal" autoComplete="off" aria-describedby={`${id}-bs-hint`} className={BIG} /></Field>
      </div>
      <Button onClick={add} icon="plus" className="justify-self-start">Next animal</Button>
      {list.length > 0 && (
        <section aria-labelledby={`${id}-h`} className="grid gap-2">
          <h3 id={`${id}-h`} className="font-semibold">Weighed, not saved yet: <span className="num">{list.length}</span>, average <span className="num">{Math.round(list.reduce((s, l) => s + l.lb, 0) / list.length).toLocaleString("en-US")} lb</span></h3>
          <ul className="grid gap-1">
            {list.map((l) => (
              <li key={l.id} className="flex items-center gap-3 rounded-[12px] border border-line bg-card px-3 py-1">
                <span className="num min-w-0 flex-1 long-text"><span className="font-semibold">Tag {l.tag}</span> · {l.lb} lb{l.score ? ` · score ${l.score}` : ""}</span>
                <Button size="sm" variant="ghost" onClick={() => write(who, list.filter((x) => x.id !== l.id))}>Remove<span className="sr-only"> tag {l.tag}</span></Button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <StockForm action={save} submit="Save all" icon="check" keepAs={offline ? "weight" : undefined} onDone={done} hidden={{ rows: list.map((l) => `${l.id}=${l.lb}:${l.score}`).join("\n") }}>
        <Field label="Day weighed" htmlFor={`${id}-day`}><TextInput id={`${id}-day`} name="day" type="date" required defaultValue={today} max={today} /></Field>
      </StockForm>
    </div>
  );
}
