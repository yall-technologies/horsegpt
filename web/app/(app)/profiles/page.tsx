import type { Metadata } from "next";
import Link from "next/link";
import { supabaseServer } from "@core/supabase/server";
import { KINDS, KIND_LABEL, kindLabel, type Kind, type Profile } from "@/lib/profiles";
import { Badge, ButtonLink, EmptyState, Icon, PageHeader, cx } from "@core/ui";

export const metadata: Metadata = { title: "Farms, riders and businesses" };

const KIND_ICON = { farm: "farm", business: "farm", rider: "user", trainer: "user", event: "calendar", producer: "calendar" } as const;

export default async function ProfilesPage({ searchParams }: { searchParams: Promise<{ kind?: string; q?: string }> }) {
  const { kind, q = "" } = await searchParams;
  const k = KINDS.includes(kind as Kind) ? (kind as Kind) : null;
  const sb = await supabaseServer();
  let query = sb.from("profiles").select("slug,kind,name,city,state,disciplines,visibility").order("name").limit(500);
  if (k) query = query.eq("kind", k);
  if (q.trim()) query = query.ilike("name", `%${q.trim().replace(/[%_]/g, "")}%`);
  const { data, error } = await query;
  const rows = (data ?? []) as Pick<Profile, "slug" | "kind" | "name" | "city" | "state" | "disciplines" | "visibility">[];
  const href = (kk: Kind | null) => `/profiles?${new URLSearchParams({ ...(kk ? { kind: kk } : {}), ...(q ? { q } : {}) })}`;

  return (
    <div className="mx-auto grid max-w-[960px] gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <PageHeader title="Farms, riders and businesses" sub="Pages members make for their farm, business, riding, training or events." />
        <ButtonLink href="/profiles/new" variant="primary" icon="plus" className="mb-5 w-full sm:w-auto">Make a page</ButtonLink>
      </div>
      <form role="search" aria-label="Pages" className="flex gap-2">
        {k && <input type="hidden" name="kind" value={k} />}
        <label htmlFor="q" className="sr-only">Page name</label>
        <div className="relative min-w-0 flex-1">
          <Icon name="search" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
          <input id="q" name="q" type="search" defaultValue={q} className="input min-h-14 pl-12 md:min-h-12" maxLength={80} placeholder="Search by name" />
        </div>
        <button className="inline-flex min-h-14 items-center rounded-[12px] border-[1.5px] border-line bg-card px-5 font-semibold hover:bg-soft md:min-h-12">Search</button>
      </form>
      <nav aria-label="Kind of page" className="-mx-1 overflow-x-auto">
        <ul className="flex min-w-max gap-2 px-1">
          {[null, ...KINDS].map((kk) => (
            <li key={kk ?? "all"}>
              <Link href={href(kk)} aria-current={kk === k ? "page" : undefined}
                className={cx("inline-flex min-h-12 items-center gap-1.5 rounded-full border-[1.5px] px-4 font-semibold no-underline",
                  kk === k ? "border-teal bg-teal text-white hover:text-white" : "border-line bg-card text-ink hover:bg-soft hover:text-ink")}>
                {kk === k && <Icon name="check" size={18} />}{kk ? KIND_LABEL[kk] : "All"}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {error ? (
        <p role="alert" className="error-box">Pages didn&rsquo;t load. Check your signal and reload the page.</p>
      ) : rows.length === 0 ? (
        <EmptyState icon="profiles" title={q || k ? "No pages match" : "No pages yet"}
          body={q || k ? "Try another name or kind." : "Be the first: make a page for your farm, your business, yourself as a rider or trainer, or an event."}
          action={{ label: "Make a page", href: "/profiles/new" }} />
      ) : (
        <ul className="grid gap-2 md:grid-cols-2">
          {rows.map((p) => (
            <li key={p.slug}>
              <Link href={`/profiles/${p.slug}`} className="flex min-h-[88px] items-center gap-4 rounded-[16px] border border-line bg-card p-3.5 text-ink no-underline hover:bg-side hover:text-ink">
                <span aria-hidden="true" className="grid h-14 w-14 shrink-0 place-items-center rounded-[12px] border-[1.5px] border-dashed border-gold-line text-muted">
                  <Icon name={KIND_ICON[p.kind]} size={22} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-bold long-text">{p.name}</span>
                  <span className="block text-[15px] text-muted long-text">{[kindLabel(p.kind), [p.city, p.state].filter(Boolean).join(", ")].filter(Boolean).join(" · ")}</span>
                  {p.visibility === "private" && <Badge tone="warn" className="mt-1"><Icon name="lock" size={14} />Only you</Badge>}
                </span>
                <Icon name="chevronRight" className="text-muted" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {rows.length === 500 && <p className="text-muted">Showing the first 500. Search by name to narrow it down.</p>}
    </div>
  );
}
