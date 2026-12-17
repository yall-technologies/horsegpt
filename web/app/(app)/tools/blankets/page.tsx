import type { Metadata } from "next";
import { BlanketLocker, BlanketSizer } from "@/components/barn/blanket-locker";
import { BlanketPanel } from "@/components/barn/blanket-panel";
import { PageHeader } from "@/components/ui/page-header";
import { BLANKET_SOURCES } from "@/lib/blanket";
import { listOwnBlankets } from "@/lib/data/blanket";
import { callName, listHorses } from "@/lib/data/care";

export const metadata: Metadata = { title: "Blankets" };

export default async function BlanketsPage() {
  const [own, horses] = await Promise.all([listOwnBlankets(), listHorses()]);
  return (
    <>
      <PageHeader title="Blankets" sub="What to put on each horse, day by day, and which of your blankets to use." />
      <div className="grid max-w-3xl gap-5">
        <BlanketPanel showLink={false} />
        <BlanketLocker blankets={own.rows} horses={horses.rows.map((h) => ({ id: h.id, name: callName(h) }))} />
        <BlanketSizer />
        <details className="text-[14.5px] text-muted"><summary className="min-h-11 cursor-pointer py-2 font-semibold text-teal">Where the numbers come from</summary>
          <ul className="grid gap-2 pl-5">{BLANKET_SOURCES.map((s) => <li key={s.href}><a href={s.href} target="_blank" rel="noopener noreferrer">{s.label}</a>. {s.supports} <span>({s.checked})</span></li>)}</ul>
        </details>
      </div>
    </>
  );
}
