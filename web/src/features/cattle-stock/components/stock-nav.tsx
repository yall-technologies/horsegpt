import { Tabs } from "@core/ui/tabs";

// The section tabs shown under the title on the five main stock screens.
const TABS = [
  { key: "list", label: "Animals", href: "/stock" },
  { key: "herds", label: "Herds", href: "/stock/herds" },
  { key: "log", label: "Log", href: "/stock/log" },
  { key: "births", label: "Births", href: "/stock/births" },
  { key: "jobs", label: "Jobs", href: "/stock/jobs" },
];

export function StockNav({ current, jobs }: { current: "list" | "herds" | "log" | "births" | "jobs"; jobs: boolean }) {
  return <Tabs label="Cattle and stock" current={current} items={TABS.filter((t) => jobs || t.key !== "jobs")} />;
}
