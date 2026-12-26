import { ShowCurrentTab } from "@core/ui/show-current-tab";
import { Tabs } from "@core/ui/tabs";
import { readLiveFlag, type SwitchKey } from "@core/policy/live-flag";

type Item = { key: string; href: string; label: string; needs?: SwitchKey };
const ITEMS: Item[] = [
  { key: "mine", href: "/results", label: "My results" },
  { key: "season", href: "/results/season", label: "My season" },
  { key: "added", href: "/results/added", label: "Added by riders" },
  { key: "following", href: "/results/following", label: "Following" },
  { key: "find", href: "/results/find", label: "Find results" },
  { key: "standings", href: "/standings", label: "Standings" },
  { key: "leaders", href: "/results/leaders", label: "Leaders", needs: "results_leaders" },
  { key: "chances", href: "/results/chances", label: "Chance of a check", needs: "results_chances" },
  { key: "challenges", href: "/results/challenges", label: "Challenges", needs: "results_challenges" },
  { key: "question", href: "/results/question", label: "Question of the day", needs: "results_daily_question" },
  { key: "racing", href: "/racing", label: "Race records and sales" },
  { key: "programs", href: "/programs", label: "Incentives" },
  { key: "disciplines", href: "/results/disciplines", label: "Coverage" },
];

// One row of tabs across every results screen, so members can move between their own results and published ones. A tab goes away with its switch.
export async function ResultsTabs({ current }: { current: string }) {
  const on = await Promise.all(ITEMS.map((i) => (i.needs ? readLiveFlag(i.needs) : true)));
  return <ShowCurrentTab key={current}><Tabs label="Results sections" items={ITEMS.filter((_, i) => on[i])} current={current} /></ShowCurrentTab>;
}
