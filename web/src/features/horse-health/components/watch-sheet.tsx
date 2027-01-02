import { Sheet } from "@/components/care/sheet";
import { todayIn } from "@/lib/care-dates";
import { callName, listCurrentHorses } from "@/lib/data/care";
import { getTz } from "@core/config/tz";
import { healthNumbers } from "../data/numbers";
import { healthSwitches } from "../data/switches";
import { WatchForm } from "./watch-form";

/** The button that starts watching horses, on its own or for one report of a sick horse. Nothing while Admin has it off. */
export async function WatchSheet({ alert }: { alert?: { id: string; title: string } }) {
  const [on, horses, tz, n] = await Promise.all([healthSwitches(), listCurrentHorses(), getTz(), healthNumbers()]);
  if (!on.watch || !horses.rows.length) return null;
  return (
    <Sheet label={alert ? "My horse was near this" : "Watch a horse"} title="Watch for a fever" icon="clock" variant="secondary">
      <WatchForm horses={horses.rows.map((h) => ({ id: h.id, name: callName(h) }))} today={todayIn(tz)} days={n.health_watch_days} checks={n.health_watch_checks} alert={alert} />
    </Sheet>
  );
}
