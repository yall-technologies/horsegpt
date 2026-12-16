import { Tabs } from "@/components/ui/tabs";

const ITEMS = [
  { key: "mine", href: "/results", label: "My results" },
  { key: "find", href: "/results/find", label: "Find results" },
  { key: "standings", href: "/standings", label: "Standings" },
  { key: "racing", href: "/racing", label: "Race records and sales" },
  { key: "programs", href: "/programs", label: "Incentives" },
  { key: "disciplines", href: "/results/disciplines", label: "Coverage" },
];

// One row of tabs across every results screen, so members can move between their own results and published ones.
export function ResultsTabs({ current }: { current: string }) {
  return <Tabs label="Results sections" items={ITEMS} current={current} />;
}
