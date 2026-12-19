import type { Metadata } from "next";
import { Card, ErrorState } from "@core/ui";
import { myHorsesHealthAction } from "../../actions/health-action";
import { daysAtZero, numberWords, type HealthRow } from "../../domain/health-words";
import { myHorsesHealth } from "../../services/health-reads";
import { ISO_DATE_CHARS } from "../../domain/text-limits";
import { MyHorsesAdminShell } from "./admin-shell";
import { HealthTable } from "./health-table";
import { HealthTile } from "./health-tile";

export const healthAdminMetadata: Metadata = { title: "My Horses health (admin)" };
const BACK = "/admin/my-horses/health";

// /admin/my-horses/health: six tiles (spec 10.5), the open alerts, then every measurement with its alert line.
export async function HealthAdminPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const note = await searchParams;
  const { rows, alerts, error } = await myHorsesHealth();
  const by = new Map(rows.map((r) => [r.measure, r]));
  const tile = (m: string) => by.get(m);
  const sw = tile("switch_diff");
  const fixes = tile("fixes_overdue");
  const claims = tile("claims_overdue");
  const open = (fixes?.today ?? 0) + (claims?.today ?? 0);
  const plain = (r: HealthRow | undefined) => r && <HealthTile key={r.measure} label={r.label} value={numberWords(r.today, r.unit)} target={r.target ?? "Reported only"} state={r.state} line={r.line} />;
  return (
    <MyHorsesAdminShell here={BACK} title="My Horses health" sub="Counts and timings only. No names, places, numbers or notes are kept." note={note}>
      {error ? <ErrorState title="The health card didn't load" body="Reload the page to try again." /> : (
        <>
          <section aria-labelledby="tiles-h" className="grid gap-3">
            <h2 id="tiles-h">Today</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {plain(tile("saves_lost"))}{plain(tile("spoken_count_diff"))}{plain(tile("list_ms"))}{plain(tile("offline_queue"))}
              {sw && <HealthTile label="Switch-over days at zero" value={`${daysAtZero(sw.line)} days`} target="14 days before step C1" state={daysAtZero(sw.line) > 0 ? "ok" : sw.state} line={sw.line} />}
              <HealthTile label="Open fix requests and claims past their days" value={String(open)} target="0" state={open > 0 ? "alert" : "ok"}
                line={(fixes?.line ?? []).map((v, i) => (v ?? 0) + (claims?.line[i] ?? 0))} />
            </div>
          </section>
          <section aria-labelledby="alerts-h" className="grid gap-2">
            <h2 id="alerts-h">Open alerts ({alerts.length})</h2>
            {alerts.length === 0 ? <p className="text-muted">No open alerts.</p> : (
              <ul className="grid gap-2">
                {alerts.map((a) => (
                  <li key={a.id}><Card className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-[15px]"><time dateTime={a.created_at} className="text-muted">{a.created_at.slice(0, ISO_DATE_CHARS)}</time> {a.message}</p>
                    <form action={myHorsesHealthAction}><input type="hidden" name="tool" value="ack" /><input type="hidden" name="alert" value={a.id} />
                      <button type="submit" className="btn btn-secondary min-h-11">Acknowledge</button></form>
                  </Card></li>
                ))}
              </ul>
            )}
          </section>
          <HealthTable rows={rows} />
        </>
      )}
    </MyHorsesAdminShell>
  );
}
