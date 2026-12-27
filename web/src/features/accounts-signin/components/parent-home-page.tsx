import Link from "next/link";
import { followLocks } from "../services/follow-locks";
import { myParentLinks } from "../services/my-parent-links";
import { FollowLockSwitch } from "./follow-lock-switch";
import { ParentAsks } from "./parent-asks";
import { myTeens } from "../services/my-teens";
import { Card, EmptyState, ErrorState, Icon, PageHeader } from "@core/ui";

const day = (s: string) => new Date(s).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

// The parent's home for linked teens (13-17 with their own account) and child riders (under 13, run by the parent).
export async function ParentHomePage() {
  const [teens, links, locks] = await Promise.all([myTeens(), myParentLinks(), followLocks()]);
  const lockOf = new Map(locks.rows.map((l) => [l.teen, l]));
  return (
    <div className="max-w-3xl">
      <PageHeader title="My kids" sub="See your teen's messages and activity, and manage child riders you added." />
      <ParentAsks links={links.rows} />
      <section aria-labelledby="teens" className="mb-6 grid gap-3">
        <h2 id="teens">My teens</h2>
        {teens.state === "error" ? <ErrorState title="Your teens didn't load" body="Reload the page to try again." />
          : teens.rows.length === 0 ? <EmptyState icon="user" title="No linked teens yet" body="Your teen asks from Settings, then Your parent or guardian. You say yes here, and our team checks." />
          : (
            <ul className="grid gap-2">
              {teens.rows.map((t) => (
                <li key={t.user_id} className="rounded-[14px] border border-line bg-card">
                  <Link href={`/parent/${t.user_id}`} className="flex min-h-14 items-center gap-3 rounded-[14px] px-4 py-3 hover:bg-soft">
                    <Icon name="user" className="text-muted" />
                    <span className="min-w-0 flex-1 font-semibold">{t.display_name}</span>
                    <span className="text-[14px] text-muted">Joined {day(t.joined_at)}</span>
                  </Link>
                  {lockOf.has(t.user_id) && <FollowLockSwitch lock={lockOf.get(t.user_id)!} />}
                </li>
              ))}
            </ul>
          )}
        <p className="text-[15px] text-muted">Each time you open your teen&rsquo;s messages or activity, it&rsquo;s recorded.</p>
      </section>
      <section aria-labelledby="kids" className="grid gap-3">
        <h2 id="kids">Child riders under 13</h2>
        <Card className="grid gap-2">
          <p>Add a child rider, and choose whether their horse and riding info can help train HorseGPT&rsquo;s AI.</p>
          <Link href="/parent/kids" className="inline-flex min-h-11 items-center font-semibold">Child riders and AI training</Link>
        </Card>
      </section>
    </div>
  );
}
