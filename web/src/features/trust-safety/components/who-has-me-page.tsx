import Link from "next/link";
import type { Metadata } from "next";
import { whoHasMe } from "@/lib/data/social";
import { Card, EmptyState, Icon, PageHeader } from "@core/ui";
import { OptOutForm } from "@/components/social/opt-out-form";
import { LoadFailed } from "@/components/social/states";

const ROLE: Record<string, string> = { client: "Client", staff: "Staff", vet: "Vet", viewer: "Viewer", admin: "Team admin", manager: "Manager", farrier: "Farrier", trainer: "Trainer", follower: "You shared your contact" };
const FROM = { barn: "barn care", team: "team", follow: "a page you follow" } as const;
const day = (s: string) => new Date(s).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

// SOC-12: which farms and businesses on HorseGPT list you, and one switch to opt out of all of them.
export async function WhoHasMePage() {
  const list = await whoHasMe();
  const clients = list.rows.filter((r) => r.role === "client");
  return (
    <div className="max-w-3xl">
      <Link href="/safety" className="mb-1 inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Safety</Link>
      <PageHeader title="Who has me" sub="Farms, barns and businesses on HorseGPT that list you, and what as." />
      {list.state === "missing" ? (
        <EmptyState icon="shield" title="This isn't switched on yet" body="Soon you'll see every business that lists you here, and opt out of all of them at once." />
      ) : list.state === "error" ? (
        <LoadFailed what="this list" href="/safety/who-has-me" />
      ) : (
        <div className="grid gap-6">
          {list.rows.length === 0 ? (
            <Card tone="cream"><p>No farm or business lists you right now.</p></Card>
          ) : (
            <ul className="grid gap-2" aria-label="Businesses that list you">
              {list.rows.map((r) => (
                <li key={`${r.source}-${r.page_id}`} className="flex flex-wrap items-center gap-3 rounded-[14px] border border-line bg-card px-4 py-3">
                  <span className="min-w-0 flex-1">
                    {r.page_slug ? <Link href={`/profiles/${r.page_slug}`} className="font-semibold underline">{r.page_name}</Link> : <span className="font-semibold">{r.page_name}</span>}
                    <span className="block text-[14px] text-muted">{ROLE[r.role] ?? r.role} · {FROM[r.source]} · since {day(r.since)}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
          <section aria-labelledby="optout-h" className="grid gap-3 rounded-[16px] border border-line bg-side p-4 md:p-5">
            <h2 id="optout-h" className="text-[18px]">{list.optedOut ? "You've opted out" : "Opt out of all businesses"}</h2>
            <p>{list.optedOut
              ? "No business can list you as a client. Places where you work (staff, vet, manager) stay."
              : `This takes you off ${clients.length === 1 ? "1 client list" : `${clients.length} client lists`} now and stops any business adding you as a client. Contact you shared with pages you follow is taken back too. Places where you work (staff, vet, manager) stay. Your own horses and records don't change.`}</p>
            <OptOutForm optedOut={list.optedOut} />
          </section>
        </div>
      )}
    </div>
  );
}
