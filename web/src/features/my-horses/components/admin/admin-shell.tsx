import type { ReactNode } from "react";
import Link from "next/link";
import { PageHeader } from "@core/ui";

const TABS = [["/admin/my-horses", "Overview"], ["/admin/my-horses/lists", "Presets and sources"], ["/admin/my-horses/words", "Words"],
  ["/admin/my-horses/fixes", "Fix requests"], ["/admin/my-horses/chips", "Chip lookups"], ["/admin/my-horses/view-as", "View as"], ["/admin/my-horses/dna", "DNA orders"], ["/admin/my-horses/health", "Health"]] as const;

// The frame of every My Horses admin page: title, its own tabs, and the saved or error line.
export function MyHorsesAdminShell({ here, title, sub, note, children }: { here: string; title: string; sub: string; note: { saved?: string; error?: string }; children: ReactNode }) {
  return (
    <div className="grid gap-4">
      <PageHeader title={title} sub={sub} />
      <nav aria-label="My Horses admin" className="flex flex-wrap gap-2">
        {TABS.map(([href, label]) => (
          <Link key={href} href={href} aria-current={href === here ? "page" : undefined}
            className={`inline-flex min-h-11 items-center rounded-[12px] border px-3 font-semibold no-underline ${href === here ? "border-teal bg-teal-soft text-teal-dark" : "border-line bg-card text-ink"}`}>{label}</Link>
        ))}
      </nav>
      {note.saved && <p role="status" className="notice">Saved. The change is in the audit log.</p>}
      {note.error && <p role="alert" className="error-box">{note.error.slice(0, 200)}</p>}
      {children}
    </div>
  );
}
