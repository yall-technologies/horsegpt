import { Tabs } from "@core/ui/tabs";

const ITEMS = [
  { key: "mine", href: "/results", label: "My results" },
  { key: "today", href: "/results/today", label: "Today" },
  { key: "find", href: "/results/find", label: "Find results" },
  { key: "standings", href: "/standings", label: "Standings" },
  { key: "racing", href: "/racing", label: "Race records and sales" },
  { key: "programs", href: "/programs", label: "Incentives" },
  { key: "disciplines", href: "/results/disciplines", label: "Coverage" },
  { key: "money", href: "/results/me", label: "My season" },
  { key: "leaders", href: "/results/leaders", label: "Leaders" },
  { key: "review", href: "/results/review", label: "Review runs" },
  { key: "following", href: "/results/following", label: "Following" },
  { key: "games", href: "/results/games", label: "Fan games" },
  { key: "challenges", href: "/results/challenges", label: "Challenges" },
  { key: "arenas", href: "/results/arenas", label: "Arenas" },
];

// One row of tabs across every results screen, so members can move between their own results and published ones.
export function ResultsTabs({ current }: { current: string }) {
  return <Tabs label="Results sections" items={ITEMS} current={current} />;
}
