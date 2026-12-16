import type { Metadata } from "next";
import Link from "next/link";
import { Badge, ButtonLink, Card, EmptyState, Icon, PageHeader, Tabs } from "@/components/ui";
import { WaveButton } from "@/components/community/meet-forms";
import { ReportMember } from "@/components/community/safety";
import { FilterBar, Hint, LoadFailed, NotOnYet, Saved } from "@/components/community/view";
import { DISCIPLINES, LOOKING_FOR, isState, lookingLabel, place } from "@/lib/community";
import { US_STATES } from "@/lib/states";
import { amIMinor, browseCards, connections, myCards, waveInbox, type MeetKind } from "@/lib/data/community-board";

export const metadata: Metadata = { title: "Meet horse people" };

type SP = { mode?: string; tab?: string; state?: string; discipline?: string; looking?: string; saved?: string; removed?: string };

// Ride buddies (every member) and dating (adults only). Make a card, wave; when both wave you can message.
export default async function MeetPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const minor = await amIMinor();
  const adultsOk = minor === false;
  const mode: MeetKind = sp.mode === "dating" && adultsOk ? "dating" : "buddy";
  const tab = sp.tab === "waves" || sp.tab === "connections" ? sp.tab : "find";
  const filters = {
    state: isState(sp.state ?? "") ? sp.state : undefined,
    discipline: (DISCIPLINES as readonly string[]).includes(sp.discipline ?? "") ? sp.discipline : undefined,
    looking: LOOKING_FOR.some(([v]) => v === sp.looking) ? sp.looking : undefined,
  };
  const cards = await myCards();
  const mine = cards.rows.find((c) => c.kind === mode) ?? null;
  const needsCard = mode === "dating" && !mine;
  const [found, inbox, conns] = await Promise.all([
    tab === "find" && !needsCard ? browseCards(mode, filters) : null,
    waveInbox(mode),
    tab === "connections" ? connections(mode) : null,
  ]);
  const q = (o: Record<string, string | undefined>) => "/community/meet?" + new URLSearchParams(Object.entries({ mode, ...o }).filter(([, v]) => v) as [string, string][]).toString();
  const waiting = inbox.rows.length;
  return (
    <>
      <PageHeader title="Meet horse people"
        sub={mode === "dating" ? "Dating for adults who love horses. Only adults who opted in can see your card." : "Find riding buddies, hauling partners and barn friends near you."}
        action={<ButtonLink href={`/community/meet/card?kind=${mode}`} variant={mine ? "secondary" : "primary"} icon={mine ? "pencil" : "plus"}>{mine ? "Edit my card" : "Make my card"}</ButtonLink>} />
      <Saved show={sp.saved === "1"}>Your card is saved.{mine && !mine.visible ? " It's hidden until you switch it on." : ""}</Saved>
      <Saved show={sp.removed === "1"}>Your card is removed.</Saved>
      {adultsOk && (
        <nav aria-label="Mode" className="mb-3 flex flex-wrap gap-2">
          {(["buddy", "dating"] as const).map((m) => (
            <Link key={m} href={`/community/meet?mode=${m}`} aria-current={mode === m ? "page" : undefined}
              className={`inline-flex min-h-12 items-center gap-2 rounded-full border-[1.5px] px-4 font-semibold no-underline ${mode === m ? "border-teal bg-teal text-white hover:text-white" : "border-line bg-card text-ink hover:bg-soft hover:text-ink"}`}>
              {m === "buddy" ? "Ride buddies" : "Dating (18+)"}
            </Link>
          ))}
        </nav>
      )}
      <Tabs label="Meet" current={tab} items={[
        { key: "find", label: "Find people", href: q({}) },
        { key: "waves", label: `Waves${waiting ? ` (${waiting})` : ""}`, href: q({ tab: "waves" }) },
        { key: "connections", label: "Connected", href: q({ tab: "connections" }) },
      ]} />
      {mine && !mine.visible && <p className="notice mb-4">Your card is hidden. <Link href={`/community/meet/card?kind=${mode}`}>Switch it on</Link> so people can find you and wave back.</p>}
      {tab === "find" && (needsCard ? (
        <EmptyState icon="heart" title="Make a dating card to see others" body="Dating is opt-in and for adults only. Only members who made a dating card can see each other." action={{ label: "Make my dating card", href: "/community/meet/card?kind=dating" }} />
      ) : (
        <>
          <FilterBar action="/community/meet" label="Filter people">
            <input type="hidden" name="mode" value={mode} />
            <div className="field"><label htmlFor="mf-state">State</label>
              <select id="mf-state" name="state" defaultValue={filters.state ?? ""} className="input"><option value="">Anywhere</option>{US_STATES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select></div>
            <div className="field"><label htmlFor="mf-disc">Rides</label>
              <select id="mf-disc" name="discipline" defaultValue={filters.discipline ?? ""} className="input"><option value="">Anything</option>{DISCIPLINES.map((d) => <option key={d}>{d}</option>)}</select></div>
            {mode === "buddy" && (
              <div className="field"><label htmlFor="mf-look">Looking for</label>
                <select id="mf-look" name="looking" defaultValue={filters.looking ?? ""} className="input"><option value="">Any</option>{LOOKING_FOR.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
            )}
          </FilterBar>
          {!found || found.state === "missing" ? <NotOnYet what="Member cards" icon="profiles" /> : found.state === "error" ? <LoadFailed what="People" href={q({})} /> : found.rows.length === 0 ? (
            <EmptyState icon="profiles" title="No one here yet" body={filters.state || filters.discipline || filters.looking ? "Try fewer filters." : "Make your card so people near you can find you."}
              action={!mine ? { label: "Make my card", href: `/community/meet/card?kind=${mode}` } : undefined} />
          ) : (
            <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" aria-label="People">
              {found.rows.map((c) => (
                <li key={c.user_id} className="grid content-between gap-3 rounded-[16px] border border-line bg-card p-4">
                  <div className="grid gap-1.5">
                    <p className="flex flex-wrap items-center gap-2"><span className="text-[17.5px] font-bold">{c.name}</span>{c.waved_me && <Badge tone="teal">Waved at you</Badge>}</p>
                    {c.headline && <p className="long-text font-medium">{c.headline}</p>}
                    <p className="text-[15px] text-muted">{[place(c.city, c.state), c.disciplines.join(", ")].filter(Boolean).join(" · ")}</p>
                    {c.about && <p className="long-text line-clamp-4 text-[15px]">{c.about}</p>}
                    {mode === "buddy" && c.looking_for.length > 0 && <p className="flex flex-wrap gap-1.5 pt-1">{c.looking_for.map((l) => <Badge key={l}>{lookingLabel(l)}</Badge>)}</p>}
                  </div>
                  {mine ? <WaveButton to={c.user_id} kind={mode} waved={c.i_waved} wavedMe={c.waved_me} name={c.name} />
                    : <p className="text-[15px]"><Link href={`/community/meet/card?kind=${mode}`}>Make your card</Link> to wave.</p>}
                  <details className="text-[15px]">
                    <summary className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 font-semibold text-muted"><Icon name="shield" size={18} />Safety</summary>
                    <div className="mt-2"><ReportMember userId={c.user_id} what={c.name} back={q({})} block /></div>
                  </details>
                </li>
              ))}
            </ul>
          )}
        </>
      ))}
      {tab === "waves" && (inbox.state === "error" ? <LoadFailed what="Waves" href={q({ tab: "waves" })} /> : inbox.rows.length === 0 ? (
        <EmptyState icon="heart" title="No new waves" body="When someone waves at you, they show here. Wave back to connect." />
      ) : (
        <ul className="grid gap-3" aria-label="Waves at you">
          {inbox.rows.map((w) => (
            <li key={w.user_id} className="grid gap-2 rounded-[16px] border border-line bg-card p-4 sm:flex sm:items-center">
              <div className="min-w-0 flex-1">
                <p className="font-bold">{w.name}</p>
                <p className="text-[15px] text-muted">{[w.headline, place(w.city, w.state)].filter(Boolean).join(" · ")}</p>
              </div>
              {mine ? <WaveButton to={w.user_id} kind={mode} waved={false} wavedMe name={w.name} /> : <Link href={`/community/meet/card?kind=${mode}`}>Make your card to wave back</Link>}
            </li>
          ))}
        </ul>
      ))}
      {tab === "connections" && (!conns || conns.state === "error" ? <LoadFailed what="Connections" href={q({ tab: "connections" })} /> : conns.rows.length === 0 ? (
        <EmptyState icon="profiles" title="No connections yet" body="When you and someone both wave, you're connected and can message each other." />
      ) : (
        <ul className="grid gap-3" aria-label="Connected">
          {conns.rows.map((w) => (
            <li key={w.user_id} className="flex flex-wrap items-center gap-3 rounded-[16px] border border-line bg-card p-4">
              <div className="min-w-0 flex-1 basis-56">
                <p className="font-bold">{w.name}</p>
                <p className="text-[15px] text-muted">{[w.headline, place(w.city, w.state)].filter(Boolean).join(" · ")}</p>
              </div>
              <ButtonLink href={`/messages/new?to=${w.user_id}`} variant="primary" size="sm" icon="chat">Message</ButtonLink>
            </li>
          ))}
        </ul>
      ))}
      <div className="mt-6"><Hint>Meet in public places first, at a show or a busy barn. Never send money. Report anyone who makes you uneasy; blocking hides you from each other at once.</Hint></div>
    </>
  );
}
