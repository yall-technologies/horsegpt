import { disciplineName } from "../domain/race";
import { PillLinks } from "./pill-links";

export function homeHref(sport: string, left: boolean, show: boolean): string {
  const p = new URLSearchParams();
  if (sport) p.set("sport", sport);
  if (left) p.set("left", "1");
  if (show) p.set("show", "1");
  const s = p.toString();
  return `/race-picks${s ? `?${s}` : ""}`;
}

/** Narrow the home lists to one sport, or to races still waiting for my pick. */
export function HomeFilters({ sports, sport, left, show }: { sports: string[]; sport: string; left: boolean; show: boolean }) {
  return (
    <PillLinks label="Narrow the list" items={[
      { label: "All races", href: homeHref("", false, show), on: !sport && !left },
      ...(sports.length > 1 ? sports.map((s) => ({ label: disciplineName(s), href: homeHref(sport === s ? "" : s, left, show), on: sport === s })) : []),
      { label: "Not picked yet", href: homeHref(sport, !left, show), on: left },
    ]} />
  );
}
