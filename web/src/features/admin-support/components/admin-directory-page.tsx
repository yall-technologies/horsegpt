import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "../server/admin";
import { ADMIN_STATUSES, AdminKeyMissing, adminFind, adminStats, type AdminRow, type AdminStats } from "@/lib/directory-admin";
import { Badge, Icon } from "@core/ui";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";

import { need } from "@core/data/need";
const BARE_50 = 50;
export const metadata: Metadata = { title: "Business directory (admin)" };

const n = (v: number | undefined) => Number(v ?? 0).toLocaleString("en-US");

export async function AdminDirectory({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; page?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 100);
  const status = ADMIN_STATUSES.some(([k]) => k === sp.status) ? sp.status ?? "" : "";
  const page = Math.max(0, Math.min(200, Number.parseInt(sp.page ?? "0", 10) || 0));
  let stats: AdminStats | null = null;
  let rows: AdminRow[] = [];
  let problem: "key" | "error" | null = null;
  try {
    [stats, rows] = await Promise.all([adminStats(), adminFind(q, status, page)]);
  } catch (e) {
    problem = e instanceof AdminKeyMissing ? "key" : "error";
  }
  const total = rows.length ? Number(need(rows[0], "rows[0]").total) : 0;
  const href = (p: Record<string, string | number>) => `/admin/directory?${new URLSearchParams(Object.entries({ q, status, ...p }).filter(([, v]) => String(v) !== "" && String(v) !== "0").map(([k, v]) => [k, String(v)]))}`;

  return (
    <div className="grid gap-5">
      <h1>Business directory (admin)</h1>
      <p><Link href="/admin/directory/waiting" className="inline-flex min-h-12 items-center font-semibold">Fixes, reported reviews, licenses, words and sponsors</Link></p>
      {problem === "key" ? (
        <ErrorState title="Admin tools aren't switched on yet." body="Add DIRECTORY_ADMIN_KEY to the Vercel project (value: the 1Password item 'HorseGPT directory admin key (DIRECTORY_ADMIN_KEY)'), then redeploy." />
      ) : problem ? (
        <ErrorState title="The directory didn't answer." body="Reload the page to try again." />
      ) : (
        <>
          {stats && (
            <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Directory numbers">
              {([["Shown", stats.shown], ["Hidden", stats.hidden], ["Merged copies", stats.merged], ["Closed", stats.closed],
                 ["Pin at street", stats.pin_street], ["Pin at ZIP area", stats.pin_zip], ["Pin at town", stats.pin_town + stats.pin_admin], ["No map pin", stats.no_pin]] as const).map(([l, v]) => (
                <div key={l} className="rounded-[14px] border border-line bg-card p-3"><dt className="text-[14px] text-muted">{l}</dt><dd className="text-[22px] font-bold">{n(v)}</dd></div>
              ))}
            </dl>
          )}
          <p className="text-[15px] text-muted">{n(stats?.changes_7d)} admin changes in the last 7 days. Nothing here deletes a listing: hide, merge and split can all be undone, and every change keeps the before and after.</p>
          <form role="search" className="flex flex-wrap gap-2">
            <label htmlFor="aq" className="sr-only">Name, listing id or phone</label>
            <input id="aq" name="q" defaultValue={q} className="input min-h-12 min-w-0 flex-1" placeholder="Name, listing id or phone" />
            {status && <input type="hidden" name="status" value={status} />}
            <button className="inline-flex min-h-12 items-center rounded-[12px] border-[1.5px] border-line bg-card px-5 font-semibold hover:bg-soft">Find</button>
          </form>
          <nav aria-label="Filter" className="flex flex-wrap gap-2">
            {ADMIN_STATUSES.map(([k, l]) => (
              <Link key={k} href={href({ status: k, page: 0 })} aria-current={status === k ? "page" : undefined}
                className={`inline-flex min-h-11 items-center rounded-full border px-4 font-semibold no-underline ${status === k ? "border-ink bg-ink text-white hover:text-white" : "border-line bg-card text-ink"}`}>{l}</Link>
            ))}
          </nav>
          {rows.length === 0 ? <EmptyState icon="search" title="No listings match" body="Try part of the name, the listing id, or 7+ digits of a phone." /> : (
            <>
              <p className="text-[15px] text-muted">{n(total)} found</p>
              <ul className="grid gap-2">
                {rows.map((r) => (
                  <li key={r.listing_id}>
                    <Link href={`/admin/directory/${encodeURIComponent(r.listing_id)}`} className="flex min-h-[72px] items-center gap-3 rounded-[14px] border border-line bg-card p-3 text-ink no-underline hover:bg-side hover:text-ink">
                      <span className="min-w-0 flex-1">
                        <span className="block font-bold long-text">{r.name}</span>
                        <span className="block text-[14.5px] text-muted long-text">{[r.page_kind, [r.city, r.state].filter(Boolean).join(", "), r.listing_id].filter(Boolean).join(" · ")}</span>
                        {r.merged_into ? <Badge tone="neutral" className="mt-1">Merged into {r.merged_into}</Badge>
                          : r.hidden ? <Badge tone="warn" className="mt-1">Hidden{r.hidden_reason ? `: ${r.hidden_reason}` : ""}</Badge> : null}
                        {!r.hidden && !r.geo_precision && <Badge tone="neutral" className="ml-1 mt-1">No map pin</Badge>}
                      </span>
                      <Icon name="chevronRight" className="text-muted" />
                    </Link>
                  </li>
                ))}
              </ul>
              <nav aria-label="More" className="flex justify-between">
                {page > 0 ? <Link href={href({ page: page - 1 })} className="inline-flex min-h-12 items-center font-semibold">Back</Link> : <span />}
                {(page + 1) * BARE_50 < total ? <Link href={href({ page: page + 1 })} className="inline-flex min-h-12 items-center font-semibold">Next</Link> : <span />}
              </nav>
            </>
          )}
        </>
      )}
    </div>
  );
}
