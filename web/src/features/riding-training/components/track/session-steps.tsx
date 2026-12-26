"use client";
import { clock } from "../../domain/ride-core";
import type { SessionStep } from "../../domain/ride-lists";
import { stepAt } from "../../domain/session-clock";
import { gaitWord } from "../../domain/sessions";
import { useSayOnce } from "./use-spoken";

export type RideSession = { key: string; label: string; steps: SessionStep[] };

/** The step to ride now, how long is left, and what comes next. Said aloud when it changes. */
export function SessionSteps({ session, elapsedMs, speak }: { session: RideSession; elapsedMs: number; speak: boolean }) {
  const now = stepAt(session.steps, elapsedMs);
  const minutes = now?.step.minutes ?? 0;
  useSayOnce(speak, now ? `${gaitWord(now.step.gait)}, ${minutes} ${minutes === 1 ? "minute" : "minutes"}` : `${session.label} is done.`);
  return (
    <section aria-label={session.label} className="grid gap-1 rounded-[16px] border-[1.5px] border-teal bg-teal-soft p-4">
      <p className="text-[15px] font-semibold text-teal-dark">{session.label}{now ? `, step ${now.index + 1} of ${session.steps.length}` : ""}</p>
      {now ? (
        <>
          <p className="flex flex-wrap items-baseline justify-between gap-2"><span className="text-[28px] font-bold">{gaitWord(now.step.gait)}</span><span className="num text-[24px] font-bold">{clock(now.leftMs)} left</span></p>
          <p className="text-[16px]">{now.next ? `Next: ${gaitWord(now.next.gait)}, ${now.next.minutes} min` : "Last step"}</p>
        </>
      ) : <p className="text-[20px] font-bold">Every step is done.</p>}
    </section>
  );
}
