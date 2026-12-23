import type { ReactNode } from "react";

// Page title block: big title with the page's one main action beside it, and at most one line of context.
export function PageHeader({ title, sub, action, children }: { title: string; sub?: ReactNode; action?: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-3 mt-1">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h1 className="min-w-0 flex-1 basis-36 long-text">{title}</h1>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      {sub && <div className="mt-1 text-[15px] text-muted">{sub}</div>}
      {children}
    </div>
  );
}
