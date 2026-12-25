"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CHECKINS_CHANGED, dropCheckIn, waitingCheckIns, type CheckInJob } from "@/lib/offline/checkin-box";
import { Button } from "@core/ui/button";
import { getOfflineMember } from "@core/offline/member";
import { sendCheckIn } from "./save-checkin";

const TRY_AGAIN_MS = 20_000;

/** Riders checked in without signal. They go in by themselves, oldest first; one the office refused shows why. */
export function WaitingCheckIns({ eventId }: { eventId: string }) {
  const router = useRouter();
  const [jobs, setJobs] = useState<CheckInJob[]>([]);
  const read = useCallback(() => { waitingCheckIns(getOfflineMember(), eventId).then(setJobs, () => setJobs([])); }, [eventId]);
  const send = useCallback(async (list: CheckInJob[]) => {
    for (const job of list) await sendCheckIn(job).catch(() => undefined);
    if (list.length && !(await waitingCheckIns(getOfflineMember(), eventId)).length) router.refresh();
  }, [eventId, router]);

  useEffect(() => {
    const first = window.setTimeout(read, 0);
    window.addEventListener(CHECKINS_CHANGED, read);
    return () => { window.clearTimeout(first); window.removeEventListener(CHECKINS_CHANGED, read); };
  }, [read]);

  useEffect(() => {
    const due = jobs.filter((j) => !j.problem);
    if (!due.length) return;
    const go = () => { if (navigator.onLine) void send(due); };
    const first = window.setTimeout(go, 0);
    const timer = window.setInterval(go, TRY_AGAIN_MS);
    window.addEventListener("online", go);
    return () => { window.clearTimeout(first); window.clearInterval(timer); window.removeEventListener("online", go); };
  }, [jobs, send]);

  if (!jobs.length) return null;
  return (
    <section aria-label="Waiting to send" className="grid gap-2 rounded-[12px] border border-line bg-soft px-3 py-3">
      <h2 className="text-[17px]">Waiting to send: {jobs.length}</h2>
      <ul className="grid gap-2">
        {jobs.map((j) => (
          <li key={j.id} className="grid gap-1 text-[15.5px]">
            <span className="font-semibold">{j.who}</span>
            {j.problem && <span role="alert">{j.problem}</span>}
            {j.problem && <span className="flex flex-wrap gap-2"><Button variant="secondary" onClick={() => void send([j])}>Try again</Button><Button variant="ghost" onClick={() => { if (window.confirm(`Take ${j.who} off this list? They were not checked in.`)) void dropCheckIn(j.id); }}>Take off the list</Button></span>}
          </li>
        ))}
      </ul>
    </section>
  );
}
