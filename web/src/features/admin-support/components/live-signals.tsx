import type { ReactNode } from "react";
import { Badge } from "@core/ui";
import { REFRESH_INTERVAL_MS } from "@core/observability/commandCenterSnapshot";
import { getSignals } from "../services/get-signals";
import { areaWords, overLimit, speedWords } from "../domain/signal-words";
import { DataTable, Section, num, td } from "./bits";
import { RefreshEvery } from "./refresh-every";

const LAST_MINUTES = 60;

function Signal({ label, value, bad, children }: { label: string; value: string; bad: boolean; children: ReactNode }) {
  return (
    <div className="grid content-start gap-1 rounded-[16px] border border-line bg-card p-4">
      <p className="flex items-center justify-between gap-2 text-[14px] font-semibold text-muted">{label}{bad && <Badge tone="danger">Past the limit</Badge>}</p>
      <p className="text-[24px] font-bold leading-tight tabular-nums">{value}</p>
      <p className="text-[14px] text-muted">{children}</p>
    </div>
  );
}

/** Speed, traffic, errors and load, from real visits in the last hour. */
export async function LiveSignals() {
  const s = await getSignals(LAST_MINUTES);
  if (!s) return <Section id="signals" title="Speed and errors"><p role="alert" className="error-box">These numbers didn&rsquo;t load. The page tries again by itself.</p><RefreshEvery ms={REFRESH_INTERVAL_MS} /></Section>;
  const over = overLimit(s);
  const limit = s.limits.signal_speed_ms;
  return (
    <Section id="signals" title="Speed and errors" sub="Signed-in visits in the last hour, as members felt them. Counts only: it never says who.">
      <RefreshEvery ms={REFRESH_INTERVAL_MS} />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Signal label="Speed" value={s.ok_most_ms === null ? "Nothing yet" : `95 of 100 ${speedWords(s.ok_most_ms)}`} bad={over.speed}>
          Half are {speedWords(s.ok_half_ms)}. Failed answers: {speedWords(s.failed_most_ms)}.{limit !== undefined && ` The target is ${speedWords(limit)}.`}
        </Signal>
        <Signal label="Traffic" value={`${num(s.answers)} answers`} bad={false}>Busiest minute: {num(s.busiest_minute)}.</Signal>
        <Signal label="Errors" value={`${num(s.failed + s.crashes)} failed or crashed`} bad={over.errors}>Failed answers: {num(s.failed)}, which is {num(over.failedPer1000)} of every 1,000. Server crashes: {num(s.crashes)}, signed-out visitors included.</Signal>
        <Signal label="Database load" value={`${num(over.full)}% full`} bad={over.load}>{num(s.connections)} of {num(s.connections_max)} connections in use. Longest question running: {num(s.longest_query_s)} seconds.</Signal>
      </div>
      {s.areas.length > 0 && (
        <DataTable caption="Slowest parts of the app" head={["Part of the app", "95 of 100 answers", "Answers", "Failed or crashed"]}>
          {s.areas.map((a) => (
            <tr key={a.area}><td className={td}>{areaWords(a.area)}</td><td className={td}>{speedWords(a.most_ms)}</td><td className={td}>{num(a.answers ?? 0)}</td><td className={td}>{num(a.failed)}</td></tr>
          ))}
        </DataTable>
      )}
    </Section>
  );
}
