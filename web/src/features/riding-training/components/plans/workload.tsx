import { Card } from "@core/ui/card";
import type { Units } from "../../domain/ride-words";
import { horseLoads, loadWords, type WorkLog } from "../../domain/workload";

/** Each horse's last 7 days against the 4 weeks before, from the rides I logged. */
export function Workload({ logs, names, today, units }: { logs: WorkLog[]; names: Map<string, string>; today: string; units: Units }) {
  const loads = horseLoads(logs, today);
  return (
    <Card className="grid gap-2">
      <h2>Your horse&apos;s workload</h2>
      {loads.length === 0 ? (
        <p className="text-muted">Nothing logged for a horse in the last 5 weeks. Log a ride and pick the horse to see it here.</p>
      ) : (
        <ul className="grid gap-2">{loads.map((h) => <li key={h.horseId}>{loadWords(names.get(h.horseId) ?? "A horse you can see", h, units)}</li>)}</ul>
      )}
      <p className="text-[14px] text-muted">Counts only the rides you logged.</p>
    </Card>
  );
}
