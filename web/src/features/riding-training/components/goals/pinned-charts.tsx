import { Card } from "@core/ui/card";
import { pinChartAction } from "../../actions/pin-chart";
import { pinnedFirst, type ChartPin } from "../../domain/chart-pins";
import { BarChart } from "../ride/bar-chart";

export type Chart = { pin: ChartPin; title: string; rows: { label: string; value: number }[]; unit: string };

/** The weekly charts, the pinned ones first. */
export function PinnedCharts({ charts, pins }: { charts: Chart[]; pins: string[] }) {
  return (
    <ul className="grid gap-4 md:grid-cols-3" aria-label="Weekly charts">
      {pinnedFirst(charts, pins).map((c) => {
        const pinned = pins.includes(c.pin);
        return (
          <li key={c.pin} className="min-w-0">
            <Card className="grid h-full content-between gap-3">
              <BarChart title={c.title} rows={c.rows} fmt={(v) => (c.unit ? `${v} ${c.unit}` : String(v))} />
              <form action={pinChartAction}>
                <input type="hidden" name="pin" value={c.pin} />
                <button type="submit" className="btn btn-secondary min-h-12" aria-label={`${pinned ? "Unpin" : "Show first"}: ${c.title}`}>{pinned ? "Unpin" : "Show first"}</button>
              </form>
              {pinned && <p className="text-[14px] text-muted">Pinned to the front.</p>}
            </Card>
          </li>
        );
      })}
    </ul>
  );
}
