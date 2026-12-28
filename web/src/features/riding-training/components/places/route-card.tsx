import Link from "next/link";
import { Badge } from "@core/ui/badge";
import { Icon } from "@core/ui/icons";
import type { SavedRoute } from "../../data/saved-routes";
import { distWords, type Units } from "../../domain/ride-core";
import { LineDrawing } from "./line-drawing";

export function RouteCard({ route, warned, units }: { route: SavedRoute; warned: boolean; units: Units }) {
  return (
    <Link href={`/ride/routes/${route.id}`} className="grid gap-2 rounded-[16px] border border-line bg-card p-3 text-ink no-underline hover:bg-side hover:text-ink">
      <LineDrawing units={units} label={`Route: ${route.name}`} lines={[{ pts: route.line }]} />
      <span className="font-semibold long-text">{route.name}</span>
      <span className="text-muted">{distWords(route.distance_m, units)}{route.mine ? " · Yours" : ""}</span>
      {warned && <span><Badge tone="gold"><Icon name="alert" size={14} />Trail warning</Badge></span>}
    </Link>
  );
}
