"use client";
import { useId, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { stageTimingAction } from "@/app/(app)/events/actions";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Field, Select, TextInput } from "@/components/care/fields";
import { parseTiming, secondsText, type TimingParse } from "@/lib/timing-import";

const FORMAT: Record<TimingParse["format"], string> = { csv: "CSV (commas)", tsv: "Tab-separated", semicolon: "CSV (semicolons)", fixed: "Fixed-width text" };

// Pick a timing file exported from the timer or scoring software, see what we read, then save it as a draft.
// The server reads the file again before saving; nothing goes public until it is published below.
export function TimingImport({ eventId, classes }: { eventId: string; classes: { id: string; name: string }[] }) {
  const id = useId();
  const router = useRouter();
  const [file, setFile] = useState<{ name: string; text: string } | null>(null);
  const [classId, setClassId] = useState(classes[0]?.id ?? "");
  const [newClass, setNewClass] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const parsed = useMemo(() => (file ? parseTiming(file.text) : null), [file]);
  const flagged = parsed?.rows.filter((r) => r.issues.length).length ?? 0;

  const save = () => start(async () => {
    if (!file) return;
    setMsg({ ok: true, text: "Saving the draft…" });
    let r: { ok: boolean; message: string };
    try { r = await stageTimingAction(eventId, { classId: classId === "new" ? "" : classId, newClass: classId === "new" ? newClass : "", fileName: file.name, text: file.text }); }
    catch { r = { ok: false, message: "No signal, or the server didn't answer. Nothing was saved: try again." }; }
    setMsg({ ok: r.ok, text: r.ok ? r.message : `Not saved. ${r.message}` });
    if (r.ok) { setFile(null); router.refresh(); }
  });

  return (
    <div className="grid gap-4">
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="Class" htmlFor={`${id}-c`}>
          <Select id={`${id}-c`} value={classId} onChange={(e) => setClassId(e.target.value)}>
            {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            <option value="new">A new class…</option>
          </Select>
        </Field>
        {(classId === "new" || !classes.length) && (
          <Field label="New class name" htmlFor={`${id}-n`}>
            <TextInput id={`${id}-n`} value={newClass} maxLength={120} onChange={(e) => { setNewClass(e.target.value); setClassId("new"); }} placeholder="For example: Open 4D" autoComplete="off" />
          </Field>
        )}
      </div>
      <Field label="Timing file" hint="CSV or text exported from your electric-eye timer or scoring software. Columns we read: order, back number, rider, horse, time, penalties." htmlFor={`${id}-f`}>
        <input id={`${id}-f`} type="file" accept=".csv,.txt,.tsv,.prn,.dat,text/csv,text/plain" aria-describedby={`${id}-f-hint`}
          className="input min-h-14 py-3 md:min-h-12"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            setMsg(null);
            if (!f) return setFile(null);
            if (f.size > 2_000_000) { setMsg({ ok: false, text: "That file is over 2 MB. Export one class at a time." }); return; }
            setFile({ name: f.name, text: await f.text() });
          }} />
      </Field>

      {parsed && (
        <section aria-labelledby={`${id}-p`} className="grid gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <h3 id={`${id}-p`}>Preview: {parsed.rows.length} rows</h3>
            <Badge>{FORMAT[parsed.format]}</Badge>
            {flagged > 0 ? <Badge tone="warn">{flagged} to check</Badge> : parsed.rows.length > 0 && <Badge tone="ok">All rows read</Badge>}
          </div>
          {parsed.warnings.map((w) => <p key={w} className="text-[15px] text-muted">{w}</p>)}
          {parsed.rows.length > 0 && (
            <div className="overflow-x-auto rounded-[12px] border border-line" tabIndex={0} role="region" aria-label="Preview of the rows read">
              <table className="w-full min-w-[620px] text-left text-[15px]">
                <caption className="sr-only">Rows read from {file?.name}</caption>
                <thead className="bg-side"><tr>{["Place", "Order", "Back", "Rider", "Horse", "Time", "Pen.", "Total"].map((h) => <th key={h} scope="col" className="px-3 py-2 font-semibold">{h}</th>)}</tr></thead>
                <tbody>
                  {parsed.rows.slice(0, 200).map((r) => (
                    <tr key={r.line} className="border-t border-line align-top">
                      <td className="px-3 py-2 num font-semibold">{r.place ?? "—"}</td>
                      <td className="px-3 py-2 num">{r.order ?? ""}</td>
                      <td className="px-3 py-2 num">{r.back ?? ""}</td>
                      <td className="px-3 py-2">{r.rider ?? ""}</td>
                      <td className="px-3 py-2">{r.horse ?? ""}</td>
                      <td className="px-3 py-2 num">{r.code ?? r.timeText ?? ""}</td>
                      <td className="px-3 py-2 num">{r.penalties || ""}</td>
                      <td className="px-3 py-2 num">
                        {r.code ? r.code : secondsText(r.total) ?? ""}
                        {r.issues.map((i) => <span key={i} className="mt-1 block text-[14px] font-semibold text-error">{i}</span>)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div>
            <Button variant="primary" onClick={save} disabled={pending || !parsed.rows.length || (classId === "new" && !newClass.trim())}>
              {pending ? "Saving…" : "Save as draft results"}
            </Button>
          </div>
        </section>
      )}
      <p role="status" aria-live="polite" className={msg ? (msg.ok ? "rounded-[12px] border border-[#B9D8BF] bg-ok-soft px-3 py-2" : "rounded-[12px] border border-[#E7B8B1] bg-error-soft px-3 py-2") : "sr-only"}>
        {msg?.text ?? ""}
      </p>
    </div>
  );
}
