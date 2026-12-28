import { Tabs } from "@core/ui";
import { ShowCurrentTab } from "@core/ui/show-current-tab";

const ITEMS = [
  { key: "home", href: "/barn", label: "Barn" },
  { key: "tools", href: "/barn/tools", label: "All barn tools" },
  { key: "whiteboard", href: "/barn/whiteboard", label: "Whiteboard" },
  { key: "horses", href: "/barn/horses", label: "Care sheets" },
  { key: "checklists", href: "/barn/checklists", label: "Checklists" },
  { key: "feed", href: "/barn/feed", label: "Feed board" },
  { key: "turnout", href: "/barn/turnout", label: "Turnout" },
  { key: "places", href: "/barn/places", label: "Stalls and pastures" },
  { key: "stock", href: "/barn/stock", label: "Stock" },
  { key: "tack", href: "/barn/tack", label: "Tack" },
  { key: "team", href: "/barn/team", label: "Team and chores" },
  { key: "billing", href: "/barn/billing", label: "Billing" },
  { key: "clients", href: "/barn/clients", label: "Clients" },
  { key: "waivers", href: "/barn/waivers", label: "Waivers" },
];
/** The screens a barn opens every day. The rest are under "All barn tools", which stays marked while one of them is open. */
export function BarnTabs({ current }: { current: string }) {
  const open = ITEMS.some((t) => t.key === current) ? current : "tools";
  return <ShowCurrentTab key={open}><Tabs label="Barn care" items={ITEMS} current={open} /></ShowCurrentTab>;
}
