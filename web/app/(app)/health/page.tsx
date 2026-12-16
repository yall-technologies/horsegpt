import type { Metadata } from "next";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { Icon, type IconName } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";

export const metadata: Metadata = { title: "Health tools" };

const TOOLS: { href: string; title: string; body: string; icon: IconName }[] = [
  { href: "/health/first-aid", title: "First aid and when to call the vet", body: "Short guides for wounds, colic signs, choke and heat stress, with links to the experts.", icon: "alert" },
  { href: "/health/laminitis", title: "Laminitis and metabolic risk", body: "A quick checklist of signs and risk factors, and what to do next.", icon: "gauge" },
  { href: "/health/alerts", title: "Disease outbreak alerts", body: "Reports of strangles, EHV and other diseases near you, with links to the source.", icon: "bell" },
  { href: "/care", title: "Vitals, weight and medicine plans", body: "Pick a horse to log temperature, pulse, weight and body score, and to tick off medicine doses.", icon: "horse" },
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
