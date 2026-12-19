import { DAY_MS, ENDS_SOON_DAYS } from "../../config/caps";
import type { Metadata } from "next";
import Link from "next/link";
import { getBusinessHorses, getLines } from "../page-people";
import { roleName, shortDate } from "../../domain/people";
import { PeopleLists } from "../../people/people-lists";
import { Flash } from "../../people/flash";
import { SubPage } from "../../people/sub-page";
import { Badge, Card, EmptyState, Tabs } from "@core/ui";
import { profileCtx } from "../people-ctx";

export const profilesSlugPeopleMetadata: Metadata = { title: "Team" };

// Business team (R3, R17): the role on a horse goes to the business; the business decides which of its own people act for it.
export async function ProfilesSlugPeopleScreen({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ tab?: string; msg?: string }> }) {
  const c = await profileCtx(params);
  const { tab, msg } = await searchParams;
  const horsesTab = tab === "horses";
  const name = c.profile.name;
  const [lines, horses] = await Promise.all([horsesTab ? null : getLines(c.page), horsesTab ? getBusinessHorses(c.profile.id) : null]);
  return (
    <SubPage back={c.back} backLabel={`Back to ${name}`} title={name}
      sub={<span className="flex flex-wrap items-center gap-2">{c.kindLabel}{!c.state.claimed && <Badge>Not claimed yet</Badge>}{c.state.frozen && <Badge tone="danger">Disputed: evidence under review</Badge>}</span>}>
      <Tabs label={`${name} sections`} current={horsesTab ? "horses" : "team"} items={[
        { key: "about", label: "About", href: c.back },
        { key: "team", label: "Team", href: c.team },
        { key: "horses", label: "Horses", href: `${c.team}?tab=horses` },
        { key: "history", label: "History", href: `${c.base}/history` },
      ]} />
      <Flash msg={msg} />
      {lines && (
        <section aria-labelledby="runs-h" className="grid gap-3">
          <h2 id="runs-h">Who runs this page</h2>
          <PeopleLists lines={lines.rows} state={c.state} load={lines.state} what={name} base={c.base} q="" isHorse={false} />
        </section>
      )}
      {horses && (
        <section aria-labelledby="horses-h" className="grid gap-3">
          <h2 id="horses-h">Horses {name} works with</h2>
          {horses.state === "error" ? (
            <p role="alert" className="error-box">The horses didn&rsquo;t load. <Link href={`${c.team}?tab=horses`}>Reload</Link> to try again.</p>
          ) : horses.rows.length === 0 ? (
            <EmptyState icon="horse" title="No horses yet"
              body={`When a horse's owners add ${name} as trainer, barn, lessee or another role, and ${name} says yes, the horse shows here.`} />
          ) : (
            <Card>
              <ul className="grid">
                {horses.rows.map((h) => {
                  const daysLeft = daysUntil(h.ends_on);
                  return (
                    <li key={`${h.horse_ref}-${h.role}`} className="flex min-h-14 items-center gap-3 border-b border-line py-2 last:border-b-0">
                      <span className="grid min-w-0 flex-1">
                        <Link href={`/horses/${encodeURIComponent(h.horse_ref)}?name=${encodeURIComponent(h.name)}&tab=people`} className="font-semibold long-text">{h.call_name || h.name}</Link>
                        <span className="text-[14px] text-muted tabular-nums">
                          {[roleName(h.role), h.ends_on ? `ends ${shortDate(h.ends_on)}` : null, h.added_by_name ? `added by ${h.added_by_name}` : null].filter(Boolean).join(" · ")}
                        </span>
                      </span>
                      {h.status === "invited"
                        ? <Badge tone="warn">Waiting</Badge>
                        : daysLeft != null && daysLeft <= ENDS_SOON_DAYS ? <Badge tone="warn">Ends in {Math.max(daysLeft, 0)} days</Badge> : <Badge tone="teal">Confirmed</Badge>}
                    </li>
                  );
                })}
              </ul>
            </Card>
          )}
          <p className="text-[14.5px] text-muted">The horse&rsquo;s owners gave {name} one role. {name} decides which of its own team work on each horse. Someone removed from the team loses every {name} horse at once.</p>
        </section>
      )}
    </SubPage>
  );
}

function daysUntil(iso: string | null) {
  return iso ? Math.ceil((Date.parse(iso) - Date.now()) / DAY_MS) : null;
}
