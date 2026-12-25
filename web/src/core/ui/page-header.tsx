import type { ReactNode } from "react";

// Page title block: big title, one line of context, and the page's one main action on the right.
export function PageHeader({ title, sub, action, children }: { title: string; sub?: ReactNode; action?: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-5 mt-1 flex flex-wrap items-end gap-4">
      <div className="min-w-0 flex-1 basis-64">
        <h1>{title}</h1>
        {sub && <div className="mt-1 text-[15px] text-muted md:text-base">{sub}</div>}
        {children}
      </div>
      {action && <div className="max-w-full shrink-0">{action}</div>}
    </div>
  );
}
