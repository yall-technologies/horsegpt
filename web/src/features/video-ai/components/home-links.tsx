import { ButtonLink } from "@core/ui/button";
import type { IconName } from "@core/ui/icons";
import type { VideoSwitches } from "../domain/run-types";

const PLACES: { href: string; label: string; icon: IconName; needs?: keyof VideoSwitches }[] = [
  { href: "/video/library", label: "My runs", icon: "video" },
  { href: "/video/everyone", label: "Everybody's runs", icon: "globe", needs: "everyone" },
  { href: "/video/arenas", label: "Arenas", icon: "pin", needs: "boards" },
  { href: "/video/compare", label: "Compare runs", icon: "eye", needs: "compare" },
  { href: "/video/reels", label: "Reels", icon: "play", needs: "reels" },
  { href: "/video/clips", label: "Event clips", icon: "ticket", needs: "clips" },
];

/** The other places in the video app that are switched on. */
export function HomeLinks({ switches }: { switches: VideoSwitches }) {
  return (
    <nav aria-label="Runs" className="mb-8">
      <ul className="flex flex-wrap gap-2">
        {PLACES.filter((p) => !p.needs || switches[p.needs]).map((p) => (
          <li key={p.href}><ButtonLink href={p.href} size="sm" icon={p.icon}>{p.label}</ButtonLink></li>
        ))}
      </ul>
    </nav>
  );
}
