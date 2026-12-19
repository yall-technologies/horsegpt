import Link from "next/link";
import { socialSwitch } from "../config/switches";
import { MINUTE_S } from "../config/caps";
import { memberNames } from "../people/member-names";
import { canHost, canModerate, clips, cohosts, moderators, questions, slot } from "./plus-data";
import { AskForm, ClipForm, InviteForm, ReplayForm, Tap } from "./plus-forms";

const clock = (s: number) => `${Math.floor(s / MINUTE_S)}:${String(s % MINUTE_S).padStart(2, "0")}`;

// Under a live: Remind me, co-hosts, Q and A, moderators, replay and clips (W41).
export async function LivePlusPanel({ stream, me, status, replay }: { stream: string; me: string | null; status: string; replay: string | null }) {
  const [co, mods, qs, cl, sl, host, mod, coOn] = await Promise.all([
    cohosts(stream), moderators(stream), questions(stream), clips(stream), slot(stream), canHost(stream), canModerate(stream), socialSwitch("social_live_cohosts"),
  ]);
  const names = await memberNames([...co.rows.map((c) => c.member), ...qs.rows.map((q) => q.asker), ...mods.rows.map((m) => m.member)]);
  const nm = (id: string) => names.get(id)?.name ?? "Member";
  const mine = co.rows.find((c) => c.member === me);
  const s = sl.rows[0];
  const h = { stream };
  return (
    <div className="grid gap-4">
      {s && status === "scheduled" && (
        <p className="flex flex-wrap items-center gap-2">{s.reminders > 0 && <span className="text-muted">{s.reminders} asked to be reminded</span>}
          <Tap what={s.reminded ? "unremind" : "remind"} hidden={h} label={s.reminded ? "Reminder on · Turn off" : "Remind me"} primary={!s.reminded} /></p>
      )}
      {mine?.status === "invited" && <div className="flex flex-wrap items-center gap-2 rounded-[14px] bg-gold-soft p-3"><span>You&rsquo;re invited as a {mine.role === "guest" ? "guest" : "co-host"}.</span><Tap what="accept" hidden={h} label="Accept" primary /><Tap what="decline" hidden={h} label="Decline" /></div>}
      {coOn && (co.rows.some((c) => c.status === "accepted") || host) && (
        <section className="grid gap-2"><h2>Hosts</h2>
          <ul className="flex flex-wrap gap-2">{co.rows.filter((c) => c.status === "accepted" || host).map((c) => <li key={c.member} className="tag">{nm(c.member)}{c.status !== "accepted" ? ` · ${c.status}` : ""}</li>)}</ul>
          {host && <InviteForm stream={stream} />}
        </section>
      )}
      <section className="grid gap-2" aria-labelledby="qa-h"><h2 id="qa-h">Questions</h2>
        {qs.rows.length === 0 && <p className="text-muted">No questions yet.</p>}
        <ul className="grid gap-2">{qs.rows.map((q) => (
          <li key={q.id} className="grid gap-1 rounded-[12px] border border-line p-3">
            <p>{q.pinned_at && <strong>Pinned · </strong>}<span className="font-semibold">{nm(q.asker)}</span>: <span className="long-text">{q.body}</span></p>
            <p className="text-[14px] text-muted">{q.answered_at ? "Answered" : q.hidden_at ? "Hidden" : ""}</p>
            {mod && <div className="flex flex-wrap gap-1">
              <Tap what="answer" hidden={{ question: q.id, ...(q.answered_at ? { off: "1" } : {}) }} label={q.answered_at ? "Not answered" : "Answered"} />
              <Tap what="pin" hidden={{ question: q.id, ...(q.pinned_at ? { off: "1" } : {}) }} label={q.pinned_at ? "Unpin" : "Pin"} />
              <Tap what="hide" hidden={{ question: q.id, ...(q.hidden_at ? { off: "1" } : {}) }} label={q.hidden_at ? "Show" : "Hide"} />
              {host && !mods.rows.some((m) => m.member === q.asker) && <Tap what="mod" hidden={{ stream, member: q.asker }} label="Make moderator" />}
            </div>}
          </li>
        ))}</ul>
        {me && status !== "ended" && <AskForm stream={stream} />}
        {mods.rows.length > 0 && <p className="text-[14.5px] text-muted">Moderators: {mods.rows.map((m) => nm(m.member)).join(", ")}</p>}
      </section>
      {(replay || cl.rows.length > 0 || (host && status === "ended")) && (
        <section className="grid gap-2"><h2>Replay and highlights</h2>
          {replay && <Link href={replay} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center font-semibold">Watch the replay</Link>}
          <ul className="grid gap-1">{cl.rows.map((c) => <li key={c.id}>{c.title} · {clock(c.start_s)} to {clock(c.end_s)}</li>)}</ul>
          {host && <><ReplayForm stream={stream} /><ClipForm stream={stream} /></>}
        </section>
      )}
    </div>
  );
}
