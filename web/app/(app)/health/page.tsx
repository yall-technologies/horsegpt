import type { Metadata } from "next";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { Icon, type IconName } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";

export const metadata: Metadata = { title: "Health tools" };

const TOOLS: { href: string; title: string; body: string; icon: IconName }[] = [
  { href: "/health/first-aid", title: "First aid and when to call the vet", body: "Sixteen short guides, a first-aid kit checklist and a printable emergency card, with links to the experts.", icon: "alert" },
  { href: "/health/laminitis", title: "Laminitis and metabolic risk", body: "A checklist, the Obel lameness grade, a daily foot log with a chart, a grazing risk helper, and a guide to EMS and Cushing's testing.", icon: "gauge" },
  { href: "/health/alerts", title: "Disease outbreak alerts", body: "Reports for your state and the states next to it, with the source and the day we last checked. Plus a page on each disease.", icon: "bell" },
  { href: "/care", title: "Vitals, weight and medicine plans", body: "Pick a horse to log a full exam (temperature, pulse, gut sounds, gums and more), see charts and trends, and tick off medicine doses.", icon: "horse" },
  { href: "/health/diseases", title: "Horse diseases to know", body: "Strangles, EHV-1, EIA, West Nile, EEE, vesicular stomatitis, flu, rabies and piroplasmosis: signs, spread, vaccine and quarantine.", icon: "shield" },
  { href: "/money", title: "Expenses and reports", body: "Track what each horse costs, split a bill between horses, and export to QuickBooks or Xero.", icon: "database" },
];

export default function HealthHubPage() {
  return (
    <>
      <PageHeader title="Health tools" sub="Check, track and learn. These tools help you notice problems early. They never replace your vet." />
      <ul className="grid gap-4 md:grid-cols-2">
        {TOOLS.map((t) => (
          <li key={t.href}>
            <Card className="h-full">
              <h2 className="mb-1 flex items-center gap-2 text-[19px]"><Icon name={t.icon} className="text-teal" />{t.title}</h2>
              <p className="mb-3 text-muted">{t.body}</p>
              <Link href={t.href} className="font-semibold">Open {t.title.split(" and ")[0].toLowerCase()}</Link>
            </Card>
          </li>
        ))}
      </ul>
    </>
  );
}
