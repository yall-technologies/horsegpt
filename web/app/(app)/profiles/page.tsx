import type { Metadata } from "next";
import Link from "next/link";
import { supabaseServer } from "@/lib/supabase/server";
import { KINDS, KIND_LABEL, type Kind, type Profile } from "@/lib/profiles";
import { EmptyState, ErrorBox } from "@/components/states";

export const metadata: Metadata = { title: "Pages" };

export default async function ProfilesPage({ searchParams }: { searchParams: Promise<{ kind?: string; q?: string }> }) {
  const { kind, q = "" } = await searchParams;
  const k = KINDS.includes(kind as Kind) ? (kind as Kind) : null;
  const sb = await supabaseServer();
  let query = sb.from("profiles").select("slug,kind,name,city,state,disciplines,visibility").order("name").limit(500);
  if (k) query = query.eq("kind", k);
  if (q.trim()) query = query.ilike("name", `%${q.trim().replace(/[%_]/g, "")}%`);
  const { data, error } = await query;
  const rows = (data ?? []) as Pick<Profile, "slug" | "kind" | "name" | "city" | "state" | "disciplines" | "visibility">[];

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1>Farms, riders and events</h1>
        <Link href="/profiles/new" className="btn btn-primary">Make a page</Link>
      </div>
      <form role="search" className="flex flex-wrap gap-2 items-end">
        <div className="field flex-1 min-w-48">
          <label htmlFor="q">Name</label>
          <input id="q" name="q" defaultValue={q} className="input" maxLength={80} />
        </div>
        <div className="field">
          <label htmlFor="kind">Kind</label>
          <select id="kind" name="kind" defaultValue={k ?? ""} className="input">
            <option value="">All kinds</option>
            {KINDS.map((x) => <option key={x} value={x}>{KIND_LABEL[x]}</option>)}
          </select>
        </div>
        <button className="btn btn-secondary">Show pages</button>
      </form>
      {error ? (
        <ErrorBox title="Pages didn't load" body="Reload the page to try again." />
      ) : rows.length === 0 ? (
        <EmptyState title={q || k ? "No pages match" : "No pages yet"}
          body={q || k ? "Try another name or kind." : "Be the first: make a page for your farm, your business, yourself as a rider or trainer, or an event."}
          action={{ label: "Make a page", href: "/profiles/new" }} />
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2">
          {rows.map((p) => (
            <li key={p.slug} className="panel p-3 grid gap-1">
              <Link href={`/profiles/${p.slug}`} className="font-semibold text-lg long-text inline-flex min-h-11 items-center">{p.name}</Link>
              <span className="text-sm"><span className="tag">{KIND_LABEL[p.kind]}</span>{p.visibility === "private" && <span className="tag ml-2">Only you</span>}</span>
              {(p.city || p.state) && <span className="text-muted text-sm">{[p.city, p.state].filter(Boolean).join(", ")}</span>}
            </li>
          ))}
        </ul>
      )}
      {rows.length === 500 && <p className="text-muted">Showing the first 500. Search by name to narrow it down.</p>}
    </div>
  );
}
