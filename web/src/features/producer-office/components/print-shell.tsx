import type { ReactNode } from "react";
import Link from "next/link";
import { PrintButton } from "@/components/producer/print-button";
import { pageCss, type PaperKey } from "../domain/print-labels";

/** A page made for paper: no app frame, black on white. The bar on top never prints. */
export function PrintShell({ back, backLabel = "Back to the event", options, paper = "letter", children }: {
  back: string; backLabel?: string; options?: ReactNode; paper?: PaperKey; children: ReactNode;
}) {
  return (
    <main id="main" className="mx-auto grid max-w-[900px] gap-4 bg-white p-4 text-black print:max-w-none print:p-0">
      <style>{pageCss(paper)}</style>
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <Link href={back} className="inline-flex min-h-11 items-center underline">{backLabel}</Link>
        {options}
        <PrintButton />
      </div>
      {children}
    </main>
  );
}

export const printTable = "w-full border-collapse text-left text-[14px] [&_td]:border [&_td]:border-black [&_td]:px-2 [&_td]:py-1 [&_th]:border [&_th]:border-black [&_th]:px-2 [&_th]:py-1";

export function PrintTable({ caption, head, children }: { caption: string; head: string[]; children: ReactNode }) {
  return (
    <div tabIndex={0} role="region" aria-label="Table (scrolls sideways on small screens)" className="overflow-x-auto print:overflow-visible">
      <table className={printTable}>
        <caption className="sr-only">{caption}</caption>
        <thead><tr>{head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
