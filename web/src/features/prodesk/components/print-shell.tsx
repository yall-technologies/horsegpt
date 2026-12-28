import Link from "next/link";
import type { ReactNode } from "react";
import { PrintButton } from "@/components/producer/print-button";

/** A page made for a home printer, with a way back that stays off the paper. */
export const PrintShell = ({ back, label, children }: { back: string; label: string; children: ReactNode }) => (
  <main id="main" className="mx-auto grid max-w-[720px] gap-4 bg-white p-4 text-ink print:max-w-none print:p-0">
    <div className="flex flex-wrap items-center gap-4 print:hidden"><Link href={back} className="inline-flex min-h-12 items-center underline">{label}</Link><PrintButton /></div>
    {children}
  </main>
);
