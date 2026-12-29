import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { meetCards, meetMatches, meetStatus, type MeetCard, type MeetMatch } from "@/lib/data/meet";
import { lookingForLabel } from "@/lib/groups-core";
import { initials } from "@/lib/social-core";
import { appSwitch } from "@core/switches/app-switch";
import { Avatar, Button, Card, EmptyState, Icon, PageHeader, Tabs } from "@core/ui";
import { BlockButton } from "@features/trust-safety";
import { LoadFailed } from "@/components/social/states";
import { ReportButton } from "@/components/groups/report-button";
import { MeetForm, MeetOffForm } from "@/components/meet/meet-form";
import { meetChooseAction, meetMessageAction } from "./actions";

export const metadata: Metadata = { title: "Meet horse people" };

// Meet horse people: 18+ only (checked in the database), off by default, both say Interested before messaging.
// Members under 18 (or with no age on file) get "page not found": they never see that this exists.
export default async function MeetPage({ searchParams }: { searchParams: Promise<{ show?: string; new?: string; error?: string }> }) {
  const [sp, st, open] = await Promise.all([searchParams, meetStatus(), appSwitch("app_meet")]);
  if (st.state === "missing") {
    return (
      <div className="mx-auto max-w-[680px]">
        <PageHeader title="Meet horse people" />
        <EmptyState icon="profiles" title="Meet isn't switched on yet" body="Nothing was lost. Try again later." />
      </div>
    );
  }
  if (st.state === "error") return <div className="mx-auto max-w-[680px]"><PageHeader title="Meet horse people" /><LoadFailed what="Meet" href="/meet" /></div>;
  const me = st.rows[0];
  if (!me || me.status === "not_allowed") notFound();
  // Admin's switch for Meet: nobody's card is read while it is off. Leaving stays open, in Settings.
  if (!open) {
    return me.status === "on"
      ? <EmptyState icon="clock" title="Meet is turned off right now" body="Other members can't see your card. Your chats are still in Messages." action={{ label: "Leave Meet", href: "/settings#meet" }} />
      : <EmptyState icon="clock" title="Meet is turned off right now" body="Please check back soon." action={{ label: "See all apps", href: "/apps" }} />;
  }

  if (me.status === "off") {
    return (
      <div className="mx-auto grid max-w-[680px] gap-4">
        <PageHeader title="Meet horse people" sub="Find riding buddies, friends or a date who loves horses. For members 18 or older." />
        <Card tone="cream" className="grid gap-2">
          <h2 className="text-[17px]">How it works</h2>
          <ul className="grid gap-1.5 text-[15.5px]">
            <li className="flex gap-2"><Icon name="lock" size={20} className="mt-0.5 shrink-0 text-teal" />It&rsquo;s off until you switch it on. Only other members who switched it on see your card.</li>
            <li className="flex gap-2"><Icon name="check" size={20} className="mt-0.5 shrink-0 text-teal" />You can message only after you both tap Interested.</li>
            <li className="flex gap-2"><Icon name="shield" size={20} className="mt-0.5 shrink-0 text-teal" />Every card has Report and Block. Meet first in a public place, like a show or a trail head.</li>
          </ul>
        </Card>
        <Card className="grid gap-3">
          <h2 className="text-[17px]">Your card</h2>
          <MeetForm initial={me} on={false} />
        </Card>
      </div>
    );
  }

  const show = sp.show === "matches" ? "matches" : "people";
  return (
    <div className="mx-auto grid max-w-[680px] gap-1">
      <PageHeader title="Meet horse people" sub="People who switched on Meet. Tap Interested; when they do too, you can message." />
      <Tabs label="Meet sections" current={show} items={[
        { key: "people", label: "People", href: "/meet" },
        { key: "matches", label: "Matches", href: "/meet?show=matches" },
      ]} />
      {sp.new === "1" && show === "matches" && <p role="status" className="notice mb-3">It&rsquo;s a match. You can message each other now.</p>}
      {sp.error === "message" && <p role="alert" className="error-box mb-3">That conversation couldn&rsquo;t open. You can message once you both tap Interested.</p>}
      {show === "matches" ? <Matches /> : <People />}
      <details className="mt-6 rounded-[16px] border border-line bg-card p-4">
        <summary className="inline-flex min-h-12 cursor-pointer items-center font-semibold">Your card and settings</summary>
        <div className="mt-3 grid gap-5">
          <MeetForm initial={me} on />
          <MeetOffForm />
        </div>
      </details>
    </div>
  );
}

async function People() {
  const cards = await meetCards();
  if (cards.state === "error") return <LoadFailed what="people" href="/meet" />;
  if (cards.rows.length === 0) {
    return <EmptyState icon="profiles" title="No new people right now" body="You've seen everyone who switched on Meet. Check back later, or look at your matches."
      action={{ label: "See matches", href: "/meet?show=matches" }} />;
  }
  return <ul className="grid gap-4">{cards.rows.map((c) => <li key={c.user_id}><PersonCard c={c} /></li>)}</ul>;
}

function CardTop({ c }: { c: MeetCard | MeetMatch }) {
  return (
    <div className="flex items-center gap-3">
      <Avatar initials={initials(c.display_name)} size={52} />
      <div className="min-w-0 flex-1">
        <h2 className="truncate text-[19px]">{c.display_name}</h2>
        <p className="text-[14.5px] text-muted">{[lookingForLabel(c.looking_for), c.state].filter(Boolean).join(" · ")}</p>
      </div>
    </div>
  );
}

function PersonCard({ c }: { c: MeetCard }) {
  const hidden = <input type="hidden" name="user" value={c.user_id} />;
  return (
    <article className="grid gap-3 rounded-[16px] border border-line bg-card p-4" aria-label={`Card for ${c.display_name}`}>
      <CardTop c={c} />
      {c.disciplines && <p className="text-[15px]"><span className="font-semibold">Rides: </span>{c.disciplines}</p>}
      {c.about && <p className="whitespace-pre-line long-text">{c.about}</p>}
      <div className="grid grid-cols-2 gap-2">
        <form action={meetChooseAction}>{hidden}<input type="hidden" name="choice" value="pass" />
          <Button type="submit" className="w-full" aria-label={`Pass on ${c.display_name}`}>Pass</Button></form>
        <form action={meetChooseAction}>{hidden}<input type="hidden" name="choice" value="interested" />
          <Button type="submit" variant="primary" icon="heart" className="w-full" aria-label={`Interested in ${c.display_name}`}>Interested</Button></form>
      </div>
      <div className="flex flex-wrap items-start gap-2 border-t border-line pt-3">
        <ReportButton kind="meet_profile" id={c.user_id} what={`${c.display_name}'s card`} compact />
        <BlockButton userId={c.user_id} back="/meet" label="Block" />
      </div>
    </article>
  );
}

async function Matches() {
  const m = await meetMatches();
  if (m.state === "error") return <LoadFailed what="your matches" href="/meet?show=matches" />;
  if (m.rows.length === 0) {
    return <EmptyState icon="heart" title="No matches yet" body="When someone you tapped Interested on taps Interested on you too, they show here." action={{ label: "See people", href: "/meet" }} />;
  }
  return (
    <ul className="grid gap-3">
      {m.rows.map((c) => (
        <li key={c.user_id}>
          <article className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
            <CardTop c={c} />
            {c.about && <p className="whitespace-pre-line long-text">{c.about}</p>}
            <form action={meetMessageAction}><input type="hidden" name="user" value={c.user_id} />
              <Button type="submit" variant="primary" icon="envelope">Message {c.display_name}</Button></form>
            <div className="flex flex-wrap items-start gap-2 border-t border-line pt-3">
              <ReportButton kind="meet_profile" id={c.user_id} what={`${c.display_name}'s card`} compact />
              <BlockButton userId={c.user_id} back="/meet" label="Block" />
            </div>
          </article>
        </li>
      ))}
    </ul>
  );
}
