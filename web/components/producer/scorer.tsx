"use client";
import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@core/ui/button";
import { cx } from "@core/ui/cx";
import { NO_TIME, NO_TIME_CODES, fmtTime, parseTime, parseTimerExport } from "@/lib/producer-core";
import { saveRunsAction, type RunInput } from "@/app/(app)/producer/office-actions-run";

type Saved = { time: number | null; code: string | null; score: number | null };
export type ScoreRun = { entryId: string; draw: number; back: string | null; rider: string; horse: string; dragBefore: boolean; saved: Saved | null };
type Local = Saved & { state: "sending" | "queued" | "saved" | "error"; message?: string };

const uuid = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID()
  : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) => (Number(c) ^ (Math.random() * 16) >> (Number(c) / 4)).toString(16)));

const shown = (s: Saved | null) => (!s ? "" : s.code ?? (s.time != null ? fmtTime(s.time) : s.score != null ? String(s.score) : ""));

// Scorer screen: one big box per run in the order of go. Runs are kept on this phone (localStorage) until the
// server confirms them, each with its own id, so a dropped signal never loses or doubles a run.
export function Scorer({ eventId, classId, runs }: { eventId: string; classId: string; runs: ScoreRun[] }) {
  const router = useRouter();
  const key = `hg-scorer-${classId}`;
  const [mode, setMode] = useState<"time" | "score">("time");
  const [values, setValues] = useState<Record<string, string>>({});
  const [local, setLocal] = useState<Record<string, Local>>({});
  const [kb, setKb] = useState(false);
  const [kbValue, setKbValue] = useState("");
  const [announce, setAnnounce] = useState("");
  const [paste, setPaste] = useState("");
  const [importMsg, setImportMsg] = useState<string | null>(null);
  const inputs = useRef<Record<string, HTMLInputElement | null>>({});
  const kbRef = useRef<HTMLInputElement>(null);

  const readQueue = useCallback((): RunInput[] => {
    try { return JSON.parse(localStorage.getItem(key) ?? "[]") as RunInput[]; } catch { return []; }
  }, [key]);
  const writeQueue = useCallback((q: RunInput[]) => { try { localStorage.setItem(key, JSON.stringify(q)); } catch { /* storage full or off */ } }, [key]);

  const flush = useCallback(async (extra: RunInput[] = []) => {
    const q = [...readQueue().filter((r) => !extra.some((x) => x.entry === r.entry)), ...extra];
    writeQueue(q);
    if (!q.length) return;
    setLocal((s) => ({ ...s, ...Object.fromEntries(q.map((r) => [r.entry, { time: r.time, code: r.code, score: r.score, state: "sending" as const }])) }));
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setLocal((s) => ({ ...s, ...Object.fromEntries(q.map((r) => [r.entry, { ...s[r.entry], time: r.time, code: r.code, score: r.score, state: "queued" as const }])) }));
      setAnnounce(`No signal. ${q.length} run${q.length > 1 ? "s" : ""} kept on this phone; they send when signal is back.`);
      return;
    }
    try {
      const res = await saveRunsAction(eventId, q);
      const left = readQueue().filter((r) => !res.some((x) => x.clientUuid === r.clientUuid));
      writeQueue(left);
      setLocal((s) => {
        const n = { ...s };
        for (const x of res) {
          const r = q.find((y) => y.clientUuid === x.clientUuid);
          if (r) n[r.entry] = { time: r.time, code: r.code, score: r.score, state: x.ok ? "saved" : "error", message: x.message };
        }
        return n;
      });
      const bad = res.filter((x) => !x.ok).length;
      setAnnounce(bad ? `${bad} run${bad > 1 ? "s" : ""} not saved. See the message on the run.` : `${res.length} run${res.length > 1 ? "s" : ""} saved.`);
      router.refresh();
    } catch {
      setLocal((s) => ({ ...s, ...Object.fromEntries(q.map((r) => [r.entry, { ...s[r.entry], time: r.time, code: r.code, score: r.score, state: "queued" as const }])) }));
      setAnnounce("No signal. Runs are kept on this phone and send when signal is back.");
    }
  }, [eventId, readQueue, writeQueue, router]);

  // Sends runs kept on this phone: once on arrival, then each time signal comes back.
  const sendKept = useEffectEvent(() => { void flush(); });
  useEffect(() => {
    const first = setTimeout(() => sendKept()); // right after the page paints, so the screen shows first
    const on = () => sendKept();
    window.addEventListener("online", on);
    return () => { clearTimeout(first); window.removeEventListener("online", on); };
  }, []);

  const toInput = (entry: string, raw: string): RunInput | string => {
    const t = raw.trim().toUpperCase();
    if (!t) return "Type a time or pick a no-time code.";
    if (NO_TIME_CODES.includes(t)) return { entry, time: null, timeText: t, code: t, score: null, clientUuid: uuid() };
    if (mode === "score") {
      const n = Number(t.replace(",", "."));
      return Number.isFinite(n) ? { entry, time: null, timeText: null, code: null, score: n, clientUuid: uuid() } : "That isn't a score.";
    }
    const time = parseTime(t);
    return time != null ? { entry, time, timeText: time.toFixed(3), code: null, score: null, clientUuid: uuid() } : "That isn't a time, like 15.234.";
  };

  const current = (r: ScoreRun): Saved | null => local[r.entryId] ?? r.saved;
  const saveOne = (r: ScoreRun, raw: string, focusNext = false) => {
    const x = toInput(r.entryId, raw);
    if (typeof x === "string") { setLocal((s) => ({ ...s, [r.entryId]: { ...(current(r) ?? { time: null, code: null, score: null }), state: "error", message: x } })); return; }
    setValues((v) => ({ ...v, [r.entryId]: "" }));
    void flush([x]);
    if (focusNext) {
      const i = runs.findIndex((y) => y.entryId === r.entryId);
      const next = runs.slice(i + 1).find((y) => !current(y));
      if (next) inputs.current[next.entryId]?.focus();
    }
  };

  const nextOpen = useMemo(() => runs.find((r) => !(local[r.entryId] ?? r.saved)), [runs, local]);

  const kbEnter = () => {
    if (!nextOpen) { setAnnounce("Every run already has a time."); return; }
    const x = toInput(nextOpen.entryId, kbValue);
    if (typeof x === "string") { setAnnounce(x); return; }
    setAnnounce(`Draw ${nextOpen.draw} (${nextOpen.horse}): ${kbValue.trim()}`);
    setKbValue("");
    void flush([x]);
    kbRef.current?.focus();
  };

  const readImport = async (file?: File | null) => {
    const text = file ? await file.text() : paste;
    if (!text.trim()) { setImportMsg("Pick the timer's file or paste its text first."); return; }
    const { by, rows, skipped } = parseTimerExport(text);
    const filled: Record<string, string> = {};
    let missed = 0;
    for (const row of rows) {
      const r = by === "back" ? runs.find((x) => x.back === String(row.key)) : runs.find((x) => x.draw === row.key);
      if (!r) { missed++; continue; }
      filled[r.entryId] = row.code ?? fmtTime(row.time);
    }
    const n = Object.keys(filled).length;
    setValues((v) => ({ ...v, ...filled }));
    setImportMsg(n ? `${n} time${n > 1 ? "s" : ""} filled by ${by === "back" ? "back number" : "draw number"}${missed ? `, ${missed} didn't match a run` : ""}${skipped ? `, ${skipped} line${skipped > 1 ? "s" : ""} skipped` : ""}. Check them, then save.` : "No times matched a run. Lines should be a draw number and a time, like 3,15.234.");
  };

  const filledToSave = runs.filter((r) => (values[r.entryId] ?? "").trim());
  const saveFilled = () => {
    const list: RunInput[] = [];
    for (const r of filledToSave) {
      const x = toInput(r.entryId, (values[r.entryId] ?? ""));
      if (typeof x !== "string") list.push(x);
    }
    if (!list.length) return;
    setValues((v) => { const n = { ...v }; for (const x of list) n[x.entry] = ""; return n; });
    void flush(list);
  };

  return (
    <div className="grid gap-4">
      <p role="status" aria-live="polite" className={cx("rounded-[12px] px-3 py-2 font-semibold", announce ? "border border-line bg-card" : "sr-only")}>{announce}</p>

      <fieldset className="flex flex-wrap items-center gap-2">
        <legend className="sr-only">What you enter</legend>
        {(["time", "score"] as const).map((m) => (
          <label key={m} className={cx("inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-[12px] border-[1.5px] px-4 font-semibold", mode === m ? "border-teal bg-teal-soft" : "border-line bg-card")}>
            <input type="radio" name="mode" value={m} checked={mode === m} onChange={() => setMode(m)} className="h-5 w-5" />{m === "time" ? "Times" : "Scores"}
          </label>
        ))}
        <label className={cx("inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-[12px] border-[1.5px] px-4 font-semibold", kb ? "border-teal bg-teal-soft" : "border-line bg-card")}>
          <input type="checkbox" checked={kb} onChange={(e) => { setKb(e.target.checked); setTimeout(() => kbRef.current?.focus(), 0); }} className="h-5 w-5" />Keyboard timer
        </label>
      </fieldset>

      {kb && (
        <div className="grid gap-2 rounded-[16px] border-2 border-teal bg-card p-4">
          <label htmlFor="kb-in" className="font-semibold">Timer input {nextOpen ? <span className="font-normal">(next: draw {nextOpen.draw}, {nextOpen.horse})</span> : null}</label>
          <input id="kb-in" ref={kbRef} value={kbValue} onChange={(e) => setKbValue(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); kbEnter(); } }}
            inputMode="decimal" autoComplete="off" className="input min-h-16 text-[28px] font-bold num" aria-describedby="kb-hint" />
          <p id="kb-hint" className="text-[15px] text-muted">Plug in a USB timer that types times like a keyboard and keep this box selected. Each time it sends (ending with Enter) fills the next run and saves it.</p>
        </div>
      )}

      <ol className="grid gap-3" aria-label="Runs in the order of go">
        {runs.map((r) => {
          const s = current(r);
          const l = local[r.entryId];
          return (
            <li key={r.entryId} className={cx("grid gap-2 rounded-[16px] border bg-card p-3 md:p-4", s && l?.state !== "error" ? "border-[#B9D8BF]" : "border-line", nextOpen?.entryId === r.entryId && "ring-2 ring-teal")}>
              {r.dragBefore && <p className="text-[14px] font-semibold text-gold-ink">Drag before this run</p>}
              <div className="flex flex-wrap items-baseline gap-x-3">
                <span className="text-[22px] font-bold num">#{r.draw}</span>
                {r.back && <span className="text-[15px] text-muted">Back <span className="num font-semibold text-ink">{r.back}</span></span>}
                <span className="min-w-0 flex-1 font-semibold long-text">{r.rider} on {r.horse}</span>
                <span className="text-[15px]" data-testid={`saved-${r.draw}`}>
                  {s ? <>{l?.state === "sending" ? "Sending… " : l?.state === "queued" ? "Kept on phone: " : l?.state === "error" ? "" : "Saved: "}<strong className="num">{shown(s)}</strong></> : <span className="text-muted">No run yet</span>}
                </span>
              </div>
              {l?.state === "error" && l.message && <p role="alert" className="rounded-[10px] border border-[#E7B8B1] bg-error-soft px-3 py-1.5 text-[15px] font-semibold">{l.message}</p>}
              <div className="flex flex-wrap items-end gap-2">
                <div className="grid min-w-[9rem] flex-1 gap-1">
                  <label htmlFor={`t-${r.entryId}`} className="text-[14px] text-muted">{mode === "time" ? "Time" : "Score"} for draw {r.draw}</label>
                  <input id={`t-${r.entryId}`} ref={(el) => { inputs.current[r.entryId] = el; }} inputMode="decimal" autoComplete="off" enterKeyHint="next"
                    value={values[r.entryId] ?? ""} onChange={(e) => setValues((v) => ({ ...v, [r.entryId]: e.target.value }))}
                    onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); saveOne(r, values[r.entryId] ?? "", true); } }}
                    placeholder={s ? shown(s) : mode === "time" ? "15.234" : "72.5"} className="input min-h-14 text-[22px] font-bold num" />
                </div>
                <Button variant="primary" onClick={() => saveOne(r, values[r.entryId] ?? "", true)}>Save<span className="sr-only"> draw {r.draw}</span></Button>
              </div>
              <div className="flex flex-wrap gap-2" role="group" aria-label={`No-time codes for draw ${r.draw}`}>
                {NO_TIME.filter(([c]) => ["NT", "DQ", "NS"].includes(c)).map(([c, word]) => (
                  <Button key={c} size="sm" variant="secondary" onClick={() => saveOne(r, c, true)}>{c}<span className="sr-only">: {word.toLowerCase()} for draw {r.draw}</span></Button>
                ))}
              </div>
            </li>
          );
        })}
      </ol>

      <section aria-labelledby="imp-h" className="grid gap-3 rounded-[16px] border border-line bg-side p-4">
        <h2 id="imp-h" className="text-[19px]">Import times from a timer</h2>
        <p className="text-[15px]">Most timers export a CSV or text file. One run per line: the draw number (or back number, if the first line says &quot;back&quot;) and the time or NT. Direct Bluetooth or cable links to a timer aren&apos;t supported yet.</p>
        <div className="grid gap-1">
          <label htmlFor="imp-file" className="font-semibold">Timer export file</label>
          <input id="imp-file" type="file" accept=".csv,.txt,text/csv,text/plain" className="input min-h-14 py-3" onChange={(e) => void readImport(e.target.files?.[0])} />
        </div>
        <div className="grid gap-1">
          <label htmlFor="imp-paste" className="font-semibold">Or paste the text</label>
          <textarea id="imp-paste" value={paste} onChange={(e) => setPaste(e.target.value)} className="input min-h-24 py-3 num" placeholder={"draw,time\n1,15.234\n2,NT"} />
          <Button variant="secondary" className="justify-self-start" onClick={() => void readImport(null)}>Read pasted times</Button>
        </div>
        {importMsg && <p role="status" className="font-semibold">{importMsg}</p>}
      </section>

      {filledToSave.length > 0 && (
        <div className="sticky bottom-2 z-10 rounded-[16px] border border-line bg-card p-3 shadow">
          <Button variant="primary" className="w-full" onClick={saveFilled}>Save {filledToSave.length} filled run{filledToSave.length > 1 ? "s" : ""}</Button>
        </div>
      )}
    </div>
  );
}
