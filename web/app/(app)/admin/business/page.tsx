import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminNav } from "@/components/admin-nav";
import { StatusForm } from "@/components/business/forms";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { longDate } from "@/lib/care-dates";
import { ORG_TYPES, SIZES, STATUSES, WANTS, allEnquiries } from "@/lib/data/business";
import { getMe } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Business enquiries" };
const label = (list: readonly (readonly [string, string])[], v: string | null) => list.find(([k]) => k === v)?.[1] ?? v ?? "";

export default async function AdminBusiness({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const me = await getMe();
  if (!me?.isAdmin) notFound();
  const sp = await searchParams;
  const status = STATUSES.some(([k]) => k === sp.status) ? sp.status! : null;
  const r = await allEnquiries(status);
  return (
    <div className="grid gap-6">
      <h1>Business enquiries (admin)</h1>
      <AdminNav current="/admin/business" />
      <nav aria-label="Filter by status" className="flex flex-wrap gap-2">
        {[["", "All"], ...STATUSES].map(([k, l]) => (
          <Link key={k} href={k ? `/admin/business?status=${k}` : "/admin/business"} aria-current={(status ?? "") === k ? "page" : undefined}
            className={`inline-flex min-h-11 items-center rounded-full border px-4 font-semibold no-underline ${(status ?? "") === k ? "border-ink bg-ink text-white hover:text-white" : "border-line bg-card text-ink"}`}>{l}</Link>
        ))}
      </nav>
      {r.state === "error" ? <ErrorState title="Enquiries didn't load." body="Reload the page to try again." />
        : r.rows.length === 0 ? <EmptyState title={r.state === "missing" ? "Enquiries aren't switched on yet" : "No enquiries"} body="Enquiries from the HorseGPT for your business page show up here." /> : (
        <ul className="grid gap-3">
          {r.rows.map((e) => (
            <li key={e.id} className="panel grid gap-2 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg long-text">{e.org_name}</h2>
                <Badge tone={e.status === "new" ? "teal" : "neutral"}>{label(STATUSES, e.status)}</Badge>
                {e.support_ticket_id && <Badge>Support ticket made</Badge>}
              </div>
              <p className="text-[15px] text-muted">{label(ORG_TYPES, e.org_type)}{e.size ? ` · ${label(SIZES, e.size)}` : ""} · {longDate(e.created_at.slice(0, 10))}</p>
              {e.wants.length > 0 && <p className="text-[15px]">Wants: {e.wants.map((w) => label(WANTS, w)).join(", ")}</p>}
              <p className="whitespace-pre-wrap long-text">{e.message}</p>
              <StatusForm id={e.id} status={e.status} note={e.admin_note} statuses={STATUSES} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
