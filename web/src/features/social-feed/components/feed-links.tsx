import Link from "next/link";
import { Icon, type IconName } from "@core/ui/icons";
import type { MoreSwitches } from "../data/more-switches";
import type { FeedSwitches } from "../data/switches";

type Way = { href: string; label: string; icon: IconName; on: boolean };

/** The way from the feed to its other screens. A part that is switched off leaves no button behind. */
export function FeedLinks({ on }: { on: FeedSwitches & MoreSwitches }) {
  const ways: Way[] = [
    { href: "/feed/explore", label: "Explore", icon: "search", on: on.explore }, { href: "/feed/videos", label: "Videos", icon: "video", on: on.videos },
    { href: "/feed/lives", label: "Lives", icon: "play", on: on.live }, { href: "/feed/sets", label: on.sets ? "Podcasts and series" : "Shared folders", icon: "mic", on: true }, { href: "/feed/map", label: "Map", icon: "map", on: on.map },
    { href: "/groups", label: "Groups", icon: "profiles", on: true }, { href: "/people", label: "Find people to follow", icon: "invite", on: true }, { href: "/feed/people", label: "My people", icon: "user", on: true },
    { href: "/feed/saved", label: "Saved", icon: "bookmark", on: true }, { href: "/feed/mine", label: "My posts", icon: "pencil", on: true },
    { href: "/feed/insights", label: "My numbers", icon: "gauge", on: on.insights }, { href: "/feed/alerts", label: "Alerts near me", icon: "alert", on: on.alerts }, { href: "/feed/settings", label: "Feed settings", icon: "settings", on: true },
  ];
  return (
    <nav aria-label="More of the feed" className="-mx-1 overflow-x-auto">
      <ul className="flex min-w-max gap-2 px-1">
        {ways.filter((w) => w.on).map((w) => (
          <li key={w.href}><Link href={w.href} className="inline-flex min-h-12 items-center gap-2 rounded-full border border-line bg-card px-4 text-[15px] font-semibold text-ink no-underline hover:bg-soft hover:text-ink"><Icon name={w.icon} size={18} className="text-muted" />{w.label}</Link></li>
        ))}
      </ul>
    </nav>
  );
}
