import { Tabs } from "@/components/ui";

const ITEMS = [
  { key: "home", href: "/barn", label: "Barn" },
  { key: "checklists", href: "/barn/checklists", label: "Checklists" },
  { key: "feed", href: "/barn/feed", label: "Feed board" },
  { key: "places", href: "/barn/places", label: "Stalls and pastures" },
  { key: "stock", href: "/barn/stock", label: "Stock" },
  { key: "tack", href: "/barn/tack", label: "Tack" },
  { key: "team", href: "/barn/team", label: "Team and chores" },
  { key: "billing", href: "/barn/billing", label: "Billing" },
  { key: "clients", href: "/barn/clients", label: "Clients" },
  { key: "waivers", href: "/barn/waivers", label: "Waivers" },
];
export function BarnTabs({ current }: { current: string }) { return <Tabs label="Barn care" items={ITEMS} current={current} />; }
