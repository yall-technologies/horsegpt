import type { ReactNode } from "react";
import { EmptyState } from "@core/ui/empty-state";
import { PageHeader } from "@core/ui/page-header";
import { ResultsTabs } from "./results-tabs";

// The frame every StatBook screen shares: title, the results tabs, and a calm "paused" state when Admin switched
// this part off (the switch is data; nothing here decides it).
export function Frame({ title, sub, tab, off, children }: { title: string; sub: string; tab: string; off?: boolean; children: ReactNode }) {
  return (
    <div className="mx-auto grid max-w-[1000px] gap-5">
      <PageHeader title={title} sub={sub} />
      <ResultsTabs current={tab} />
      {off ? <EmptyState icon="pause" title="This part of Results is paused" body="An admin turned it off for now. Everything you saved is kept." /> : children}
    </div>
  );
}

// A titled card section with an optional count.
export function Block({ title, n, children }: { title: string; n?: number; children: ReactNode }) {
  return (
    <section className="grid gap-2 rounded-[16px] border border-line bg-card p-4 md:p-5" aria-label={title}>
      <h2 className="text-[19px]">{title}{n != null ? <span className="ml-2 text-muted num">{n}</span> : null}</h2>
      {children}
    </section>
  );
}

export const Line = ({ children }: { children: ReactNode }) => <li className="flex min-h-12 flex-wrap items-center gap-x-4 gap-y-2 py-2">{children}</li>;
