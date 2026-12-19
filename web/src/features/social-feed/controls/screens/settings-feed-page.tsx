import Link from "next/link";
import type { Metadata } from "next";
import { Icon, PageHeader } from "@core/ui";
import { socialSwitch } from "../../config/switches";
import { MINUTE_S } from "../../config/caps";
import { myControls, topicDayChoices, type Person } from "../control-data";
import { FEED_TABS } from "../feed-tabs";
import { OneTap, PinFeeds, TopicForm } from "../control-forms";

export const settingsFeedMetadata: Metadata = { title: "Feed settings" };

// W33: everything that shapes my feed in one place.
export async function SettingsFeedScreen() {
  const [c, days, topicsOn] = await Promise.all([myControls(), topicDayChoices(), socialSwitch("social_topic_feeds")]);
  return (
    <div className="mx-auto grid max-w-[680px] gap-5">
      <Link href="/feed" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Feed</Link>
      <PageHeader title="Feed settings" sub="Only you see these. Nobody is told." />
      <p className="flex flex-wrap gap-4"><Link href="/settings/activity" className="inline-flex min-h-12 items-center font-semibold">Your activity, time and quiet hours</Link><Link href="/memories" className="inline-flex min-h-12 items-center font-semibold">Memories</Link><Link href="/studio/earnings" className="inline-flex min-h-12 items-center font-semibold">Fan Club and earnings</Link></p>
      <Section title="Tabs to show first"><PinFeeds all={FEED_TABS.map((t) => ({ key: t.key, label: t.label }))} pinned={c.pinned} /></Section>
      {topicsOn && (
        <Section title="Topics">
          <TopicForm days={days} />
          {c.topics.map((t) => (
            <Row key={t.topic} label={`#${t.topic}: show ${t.pref}${t.expires_at ? ` until ${new Date(t.expires_at).toLocaleDateString()}` : ""}`}>
              <OneTap what="drop_topic" topic={t.topic} label="Remove" />
            </Row>
          ))}
        </Section>
      )}
      <People title="Snoozed" rows={c.snoozed} none="No one snoozed." what="unsnooze" label="Wake up" />
      <People title="Restricted" rows={c.restricted} none="No one restricted." what="unrestrict" label="Unrestrict" />
      <Section title="Posts you hid">
        <Row label={c.hidden === 1 ? "1 post hidden" : `${c.hidden} posts hidden`}>{c.hidden > 0 && <OneTap what="clear_hidden" label="Show them again" />}</Row>
      </Section>
      <Section title="Watch history">
        {c.watched.rows.length === 0 ? <p className="text-muted">Nothing watched yet.</p> : (
          <ul className="grid gap-1">{c.watched.rows.map((w) => (
            <li key={w.video_id}><Link href={`/videos/${w.video_id}`} className="inline-flex min-h-12 items-center font-semibold">{new Date(w.last_at).toLocaleDateString()} · {w.finished ? "Finished" : `${Math.round(w.seconds / MINUTE_S)} min`}</Link></li>
          ))}</ul>
        )}
        {c.watched.rows.length > 0 && <OneTap what="clear_history" label="Clear watch history" danger />}
      </Section>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="grid gap-2"><h2>{title}</h2>{children}</section>;
}
function Row({ label, children }: { label: string; children?: React.ReactNode }) {
  return <div className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-line bg-card px-3.5 py-1.5"><span>{label}</span>{children}</div>;
}
function People({ title, rows, none, what, label }: { title: string; rows: Person[]; none: string; what: string; label: string }) {
  return (
    <Section title={title}>
      {rows.length === 0 ? <p className="text-muted">{none}</p> : rows.map((p) => (
        <Row key={p.id} label={p.until ? `${p.name} · until ${new Date(p.until).toLocaleDateString()}` : p.name}>
          <OneTap what={what} target={p.id} label={label} />
        </Row>
      ))}
    </Section>
  );
}
