import { Badge } from "@core/ui/badge";
import { Card } from "@core/ui/card";
import { ErrorState } from "@core/ui/error-state";
import type { BoardRow } from "../../data/saved-routes";
import { minutesWords } from "../../domain/ride-core";

export function RouteBoard({ rows, failed, days }: { rows: BoardRow[]; failed: boolean; days: number }) {
  return (
    <Card className="grid gap-2">
      <h2>Who rides it, last {days} days</h2>
      {failed ? <ErrorState title="The list didn't load." body="Reload the page to try again." /> : !rows.length ? (
        <p className="text-muted">No rides on this route yet. Tap Follow this route to be the first.</p>
      ) : (
        <ol className="grid gap-2" aria-label="Riders on this route">
          {rows.map((r, i) => (
            <li key={i} className="flex flex-wrap items-center gap-2">
              <span className="font-semibold long-text">{r.place}. {r.rider_name}{r.me ? " (you)" : ""}</span>
              <span className="text-muted">{r.rides} {r.rides === 1 ? "ride" : "rides"}{r.best_minutes ? `, shortest ${minutesWords(r.best_minutes)}` : ""}</span>
              {r.place === 1 && <Badge tone="teal">Rides it most</Badge>}
              {r.check_it && <Badge tone="gold">Fast for a horse: worth a check</Badge>}
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
