import { Badge } from "@core/ui/badge";
import { DESK_START } from "../config/limits";
import { appSettings } from "../services/app-settings";
import { frozenStock } from "../services/load-orders";

export async function DeskStock({ stallion }: { stallion: string }) {
  const [stock, settings] = await Promise.all([frozenStock(stallion), appSettings()]);
  return (
    <p className="flex flex-wrap items-center gap-2 rounded-[16px] border border-line bg-card px-4 py-3">
      <span className="font-semibold">Frozen doses on hand:</span>
      <span className="num">{stock ?? "not logged yet"}</span>
      {stock != null && stock < settings.number("semen_low_doses", DESK_START.lowDoses) && <Badge tone="warn">Low</Badge>}
    </p>
  );
}
