import type { Metadata } from "next";
import Link from "next/link";
import { ButtonLink, PageHeader } from "@core/ui";
import { socialLimits } from "../../config/limits";
import { socialSwitch } from "../../config/switches";
import { LoadFailed } from "../../posts/states";
import type { Loaded } from "@core/data/safe";
import { communities, episodes, streams, type Stream } from "../live-data";
import { JoinButton } from "../live-forms";

export const liveMetadata: Metadata = { title: "Live" };

const when = (iso: string) => new Date(iso).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

function Section<T>({ title, list, empty, what, children }: { title: string; list: Loaded<T>; empty: string; what: string; children: (rows: T[]) => React.ReactNode }) {
  return (
    <section className="grid gap-3" aria-label={title}>
      <h2 className="text-[19px] font-bold">{title}</h2>
      {list.state === "missing" ? <p className="text-muted">This isn&rsquo;t switched on yet.</p>
        : list.state === "error" ? <LoadFailed what={what} href="/live" />
        : list.rows.length === 0 ? <p className="text-muted">{empty}</p>
        : children(list.rows)}
    </section>
  );
}

function StreamRow({ s }: { s: Stream }) {
  return (
    <li>
      <Link href={`/live/${s.id}`} className="grid min-h-12 gap-1 rounded-[16px] border border-line bg-card p-4 no-underline">
        <span className="font-semibold">{s.status === "live" && <span className="mr-2 rounded-full bg-error px-2 py-0.5 text-[13px] text-white">LIVE</span>}{s.title}</span>
        <span className="text-[14.5px] text-muted">{s.status === "live" ? "Started" : "Starts"} {when(s.starts_at)}</span>
      </Link>
    </li>
  );
}

// SO-24: live streams, podcasts and communities in one place.
export async function LiveScreen() {
  const lim = await socialLimits();
  const n = lim.social_feed_page_size;
  const [now, soon, pods, comms, canLive, roomsOn, partyOn] = await Promise.all([streams("live", n), streams("scheduled", n), episodes(n), communities(n), socialSwitch("social_live"), socialSwitch("social_audio_rooms"), socialSwitch("social_watch_party")]);
  return (
    <div className="mx-auto grid max-w-[680px] gap-6">
      <PageHeader title="Live" sub="Streams, podcasts and communities from members." />
      <div className="flex flex-wrap gap-2">
        {canLive && <ButtonLink href="/live/new" variant="primary" icon="play">Go live</ButtonLink>}
        <ButtonLink href="/live/new#episode" icon="speaker">Add a podcast episode</ButtonLink>
        <ButtonLink href="/live/new#community" icon="plus">Start a community</ButtonLink>
        {roomsOn && <ButtonLink href="/live/rooms" icon="mic">Audio rooms</ButtonLink>}
        {partyOn && <ButtonLink href="/live/together" icon="video">Watch together</ButtonLink>}
      </div>
      {!canLive && <p className="text-[14.5px] text-muted">Going live is switched off right now. You can still watch, listen and join.</p>}
      <Section title="Live now" list={now} what="live streams" empty="Nobody is live right now.">{(rows) => <ul className="grid gap-2">{rows.map((s) => <StreamRow key={s.id} s={s} />)}</ul>}</Section>
      <Section title="Coming up" list={soon} what="upcoming streams" empty="No streams scheduled yet.">{(rows) => <ul className="grid gap-2">{rows.map((s) => <StreamRow key={s.id} s={s} />)}</ul>}</Section>
      <Section title="Podcasts" list={pods} what="podcasts" empty="No episodes yet.">
        {(rows) => (
          <ul className="grid gap-3">
            {rows.map((e) => (
              <li key={e.id} className="grid gap-2 rounded-[16px] border border-line bg-card p-4">
                <p className="font-semibold">{e.title}<span className="block text-[14.5px] font-normal text-muted">{e.show_title} · {when(e.published_at)}</span></p>
                {e.about && <p className="long-text">{e.about}</p>}
                <audio controls preload="none" src={e.audio_url} className="w-full" aria-label={`Play ${e.title}`} />
              </li>
            ))}
          </ul>
        )}
      </Section>
      <Section title="Communities" list={comms} what="communities" empty="No communities yet. Start the first one.">
        {(rows) => (
          <ul className="grid gap-3">
            {rows.map((c) => (
              <li key={c.id} className="grid gap-2 rounded-[16px] border border-line bg-card p-4">
                <p className="font-semibold">{c.name}<span className="block text-[14.5px] font-normal text-muted">{c.members} {c.members === 1 ? "member" : "members"}{c.paid ? " · Paid" : " · Free"}</span></p>
                {c.about && <p className="long-text">{c.about}</p>}
                {c.mine ? <p className="text-[14.5px] text-muted">You run this community.</p> : <JoinButton id={c.id} joined={c.joined} paid={c.paid} />}
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}
