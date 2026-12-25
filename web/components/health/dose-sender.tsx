"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@core/ui/button";
import { getOfflineMember } from "@core/offline/member";
import { dropDose, keepDose, waitingDoses } from "@/lib/offline/dose-box";
import { sendDose, type DoseResult } from "./save-dose";
import { useWaitingDoses } from "./use-waiting-doses";

/** On every signed-in page: sends the doses saved without signal, and says what is still waiting. */
export function DoseSender() {
  const waiting = useWaitingDoses();
  const router = useRouter();
  const busy = useRef(false);
  const [sent, setSent] = useState<DoseResult[]>([]);
  const send = useCallback(async () => {
    if (busy.current || !navigator.onLine) return;
    busy.current = true;
    try {
      const done: DoseResult[] = [];
      for (const job of await waitingDoses(getOfflineMember())) {
        const r = await sendDose(job);
        if (r.waiting) break;
        if (r.ok) { await dropDose(job.id); done.push({ ...r, message: `${job.what}: ${r.message}` }); }
        else await keepDose({ ...job, problem: r.message });
      }
      if (done.length) { setSent((old) => [...old, ...done]); router.refresh(); }
    } catch { /* The phone's storage is blocked: nothing is waiting in it. */ } finally { busy.current = false; }
  }, [router]);
  useEffect(() => {
    const first = window.setTimeout(() => void send(), 0);
    const go = () => void send();
    window.addEventListener("online", go);
    return () => { window.clearTimeout(first); window.removeEventListener("online", go); };
  }, [send]);
  if (!waiting.length && !sent.length) return null;
  return (
    <section aria-label="Doses saved on this phone" className="notice mb-4 grid gap-3">
      {sent.map((r, i) => <p key={i} role={r.warn ? "alert" : "status"} className={`long-text ${r.warn ? "font-semibold text-error" : ""}`}>{r.message}</p>)}
      {sent.length > 0 && <Button size="sm" variant="ghost" className="justify-self-start" onClick={() => setSent([])}>OK</Button>}
      {waiting.map((j) => (
        <div key={j.id} className="grid gap-2">
          <p role="status" className="long-text"><span className="font-semibold">{j.what}</span> is saved on this phone. {j.problem ? `It couldn't be sent: ${j.problem}` : "It sends by itself when there's signal."}</p>
          {j.problem && (
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={() => void send()}>Try again</Button>
              <Button size="sm" variant="ghost" onClick={() => { if (window.confirm(`Take ${j.what} off this phone? It was never saved to the horse's record.`)) void dropDose(j.id); }}>Take it off this phone</Button>
            </div>
          )}
        </div>
      ))}
    </section>
  );
}
