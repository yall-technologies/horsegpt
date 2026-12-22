import { Card } from "@core/ui";

export function RanchMap({ rows }: { rows: { id: string; label: string }[] }) {
  return (
    <Card>
      <p>Aerial ranch, pasture and arena map</p>
      <div className="relative mt-3 h-64 rounded-[12px] border border-line bg-side" role="img" aria-label="Ranch map">
        {rows.length === 0 ? <p className="p-3 text-ink">No parcels on the map yet.</p> : null}
        {rows.map((row, index) => (
          <div key={row.id} className="absolute rounded-[8px] border border-teal bg-teal-soft text-ink"
            style={{ left: `${index + 1}0%`, top: "18%", width: "28%", height: "28%" }}>
            <span className="p-2 text-[14px] font-semibold">{row.label}</span>
          </div>
        ))}
      </div>
    </Card>
  );
}
