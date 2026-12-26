import Link from "next/link";
import { Icon } from "@core/ui/icons";
import { alertsNearMe } from "../data/alerts";

/** One line at the top of the feed when there is a severe weather warning or a horse disease report near me. */
export async function AlertLine() {
  const a = await alertsNearMe(), severe = a.weather.filter((w) => w.severe), what = [severe[0]?.event, a.disease[0] && `${a.disease[0].disease} reported in ${a.disease[0].state}`].filter(Boolean).join(". ");
  if (!what) return null;
  return <Link href="/feed/alerts" className="flex min-h-12 items-center gap-3 rounded-[14px] border border-gold-line bg-gold-soft px-4 py-2 font-semibold text-ink no-underline hover:text-ink"><Icon name="alert" size={20} className="shrink-0" /><span className="long-text">{what}</span></Link>;
}
