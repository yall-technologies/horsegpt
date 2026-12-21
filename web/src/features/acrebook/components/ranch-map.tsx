import { Card } from "@core/ui";

const PLOTS = [
  { id: "ranch", label: "Ranch", x: "8%", y: "10%", w: "84%", h: "80%" },
  { id: "pasture", label: "Pasture", x: "16%", y: "22%", w: "40%", h: "36%" },
  { id: "arena", label: "Arena", x: "58%", y: "48%", w: "26%", h: "28%" },
] as const;

export function RanchMap() {
  return (
    <Card>
      <p>Aerial ranch, pasture and arena map</p>
      <div className="relative mt-3 h-64 rounded-[12px] border border-line bg-side" role="img" aria-label="Ranch map">
        {PLOTS.map((plot) => (
          <div key={plot.id} className="absolute rounded-[8px] border border-teal bg-teal-soft text-ink"
            style={{ left: plot.x, top: plot.y, width: plot.w, height: plot.h }}>
            <span className="p-2 text-[14px] font-semibold">{plot.label}</span>
          </div>
        ))}
      </div>
    </Card>
  );
}
