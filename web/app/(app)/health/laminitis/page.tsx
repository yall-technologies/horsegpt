import type { Metadata } from "next";
import { LaminitisChecker } from "@/components/health/laminitis-checker";
import { PageHeader } from "@/components/ui/page-header";
import { LAMINITIS_SOURCES } from "@/lib/laminitis";

export const metadata: Metadata = { title: "Laminitis and metabolic risk" };

export default function LaminitisPage() {
  return (
    <>
      <PageHeader title="Laminitis and metabolic risk" sub="Tick the signs you see and the risk factors that apply. The result says what to do next. It is not a diagnosis." />
      <LaminitisChecker />
      <section className="mt-8" aria-labelledby="lam-sources">
        <h2 id="lam-sources" className="mb-2 text-[18px]">Read more</h2>
        <ul className="grid list-disc gap-1 pl-5">
          {LAMINITIS_SOURCES.map((s) => <li key={s.href}><a href={s.href} target="_blank" rel="noopener noreferrer">{s.label}</a></li>)}
        </ul>
      </section>
    </>
  );
}
