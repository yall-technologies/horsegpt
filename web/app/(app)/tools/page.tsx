import type { Metadata } from "next";
import Link from "next/link";
import { UnitsSwitch } from "@/components/tools/units-switch";
import { Icon } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { getUnits } from "@/lib/data/tools";
import { TOOLS } from "@/lib/tools/catalog";

export const metadata: Metadata = { title: "Tools" };

// Every tool as a card, grouped. Units switch at the bottom applies to all of them.
export default async function ToolsHub() {
  const units = await getUnits();
  const groups = ["Calculators", "Riding and runs", "Barn and safety"] as const;
  return (
    <>
      <PageHeader title="Tools" sub="Calculators, a run timer, a course designer, stall cards and more. Everything works on your phone at the barn." />
      <div className="grid gap-7">
        {groups.map((g) => (
          <section key={g} aria-labelledby={`g-${g}`}>
            <h2 id={`g-${g}`} className="mb-3">{g}</h2>
            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {TOOLS.filter((t) => t.group === g).map((t) => (
                <li key={t.href}>
                  <Link href={t.href} className="flex h-full min-h-11 gap-3.5 rounded-[16px] border border-line bg-card p-4 text-ink no-underline hover:bg-side hover:text-ink">
                    <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-[12px] border border-line bg-side text-teal"><Icon name={t.icon} size={22} /></span>
                    <span className="grid min-w-0 gap-0.5">
                      <span className="font-bold">{t.title}</span>
                      <span className="text-[15px] text-muted">{t.body}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
        <section aria-label="Units" className="rounded-[16px] border border-line bg-side p-4">
          <UnitsSwitch current={units} compact />
        </section>
      </div>
    </>
  );
}
