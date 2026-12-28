import { Badge, Card } from "@core/ui";
import type { SourceRow } from "../server/data-sources";
import { sourceSetAction } from "../services/source-set-action";
import { when } from "./bits";
import { ReasonForm } from "./reason-form";

const HOUR = 60;
const DAY = 1440;
const RESULT: Record<string, string> = { worked: "It worked", "no-work": "Nothing to do", timeout: "Ran out of time", killed: "Stopped" };

const every = (minutes: number) => {
  const [size, unit] = minutes % DAY === 0 ? [DAY, "day"] : minutes % HOUR === 0 ? [HOUR, "hour"] : [1, "minute"];
  const n = minutes / size;
  return n === 1 ? `Every ${unit}` : `Every ${n} ${unit}s`;
};
const yesNo = (v: boolean | null) => (v ? "Yes" : "No");

function Fields({ s }: { s: SourceRow }) {
  if (s.kind === "source") {
    return (
      <>
        {([["shown", "Shown to members", s.shown], ["ai_reads", "Read by the AI", s.ai_reads]] as const).map(([name, label, on]) => (
          <label key={name} className="flex min-h-11 items-center gap-3">
            <input type="checkbox" name={name} defaultChecked={on ?? false} className="h-6 w-6" />{label}
          </label>
        ))}
      </>
    );
  }
  return (
    <>
      <div className="field">
        <label htmlFor={`${s.id}-minutes`}>Minutes between pulls</label>
        <input id={`${s.id}-minutes`} name="minutes_between" type="number" inputMode="numeric" min={5} max={43200} defaultValue={s.minutes_between ?? undefined} required className="input min-h-12" />
      </div>
      <div className="field">
        <label htmlFor={`${s.id}-rate`}>Most requests a minute</label>
        <input id={`${s.id}-rate`} name="a_minute" type="number" inputMode="numeric" min={1} max={600} defaultValue={s.a_minute ?? undefined} required className="input min-h-12" />
      </div>
    </>
  );
}

export function SourceCard({ s }: { s: SourceRow }) {
  const hidden = { kind: s.kind, id: s.id };
  return (
    <Card className="grid gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="long-text font-semibold">{s.name}</h3>
        <Badge tone={s.running ? "ok" : "warn"}>{s.running ? "Running" : "Stopped"}</Badge>
      </div>
      {s.kind === "puller" ? (
        <p className="text-[15px] text-muted">
          {s.minutes_between ? `${every(s.minutes_between)}. ` : ""}
          {s.last_run ? `Last pull ${when(s.last_run)}. Last result: ${RESULT[s.last_result ?? ""] ?? "Not recorded"}.` : "It has not pulled anything yet."}
        </p>
      ) : (
        <p className="text-[15px] text-muted">Shown to members: {yesNo(s.shown)}. Read by the AI: {yesNo(s.ai_reads)}.</p>
      )}
      {s.note && <p className="long-text text-[15px]">{s.note}</p>}
      <details>
        <summary className="flex min-h-11 cursor-pointer items-center font-semibold">Change {s.name}</summary>
        <div className="grid gap-4 pt-2">
          <ReasonForm action={sourceSetAction} hidden={hidden} buttons={[{ value: "save", label: "Save changes", variant: "primary" }]} idPrefix={`${s.id}-save`}>
            <Fields s={s} />
          </ReasonForm>
          {/* A new key once it stops or starts, so the opposite button shows without a reload. */}
          <ReasonForm key={s.running ? "stop" : "start"} action={sourceSetAction} hidden={hidden} idPrefix={`${s.id}-run`}
            buttons={[s.running ? { value: "stop", label: "Stop", variant: "danger", confirm: "Tap again to stop" } : { value: "start", label: "Start" }]} />
        </div>
      </details>
    </Card>
  );
}
