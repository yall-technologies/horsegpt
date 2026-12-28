import Link from "next/link";
import { Card } from "@core/ui/card";
import { sessionRemoveAction } from "../../actions/session-remove";
import type { SessionStep } from "../../domain/ride-lists";
import { gaitWord, totalMinutes } from "../../domain/sessions";
import { minutesWords } from "../../domain/ride-words";
import { OneButton } from "../plans/one-button";
import { SessionBuilder } from "./session-builder";

export type SessionView = { id: string; key: string; name: string; about: string; steps: SessionStep[]; mine: boolean; shared: boolean };

export function SessionCard({ s, track }: { s: SessionView; track: boolean }) {
  return (
    <li>
      <Card className="grid content-start gap-3">
        <h2 className="long-text">{s.name}</h2>
        <p className="text-muted">{[minutesWords(totalMinutes(s.steps)), s.mine && "Yours"].filter(Boolean).join(" · ")}</p>
        {s.about && <p className="long-text">{s.about}</p>}
        <ol className="grid gap-1" aria-label={`${s.name} steps`}>
          {s.steps.map((step, i) => (
            <li key={i} className="flex justify-between gap-3 border-t border-line pt-1 first:border-0">
              <span><span className="num text-muted">{i + 1}. </span><span className="font-semibold">{gaitWord(step.gait)}</span></span>
              <span className="num">{step.minutes} min</span>
            </li>
          ))}
        </ol>
        {track && <Link href={`/ride/track?session=${encodeURIComponent(s.key)}`} className="btn btn-primary min-h-12 justify-self-start no-underline">Ride this now<span className="sr-only">: {s.name}</span></Link>}
        {s.mine && (
          <>
            <details>
              <summary className="flex min-h-12 cursor-pointer items-center font-semibold">Change<span className="sr-only">: {s.name}</span></summary>
              <div className="mt-2"><SessionBuilder old={s} /></div>
            </details>
            <OneButton action={sessionRemoveAction} id={s.id} label="Remove" confirm="Tap again to remove" />
          </>
        )}
      </Card>
    </li>
  );
}
