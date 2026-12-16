import type { Metadata } from "next";
import { getMe } from "@/lib/supabase/server";
import { fileLinks, listVoiceNotes } from "@/lib/data/learn";
import { formatSeconds } from "@/lib/learn-core";
import { Badge, Card, EmptyState, PageHeader, buttonClass } from "@/components/ui";
import { ConfirmButton } from "@/components/confirm-button";
import { LoadFailed } from "@/components/social/states";
import { LearnTabs, NotOnYet, SectionTitle } from "@/components/learn/parts";
import { VoiceNotePlayer } from "@/components/learn/voice-note-player";
import { VoiceRecorder } from "@/components/learn/voice-recorder";
import { deleteVoiceNote } from "../actions";

export const metadata: Metadata = { title: "Voice notes" };

const when = (iso: string) => new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export default async function VoicePage() {
  const [notes, me] = await Promise.all([listVoiceNotes(), getMe()]);
  const incoming = notes.rows.filter((n) => n.direction === "in");
  const sent = notes.rows.filter((n) => n.direction === "out");
  const links = await fileLinks(incoming.map((n) => n.file_path));
  const sentLinks = await fileLinks(sent.slice(0, 20).map((n) => n.file_path));
  return (
    <div className="mx-auto max-w-[760px]">
      <PageHeader title="Voice notes" sub="Your coach records a short note; you play it in the arena with big buttons." />
      <LearnTabs current="voice" />
      <p className="mb-5 text-[15px] text-muted">
        These are recorded notes, not a live call. Live two-way talking while you ride isn&rsquo;t part of HorseGPT yet.
        Riders under 18 only get notes from people they follow or share a farm or team with.
      </p>
      {notes.state === "missing" ? <NotOnYet what="Voice notes" />
        : notes.state === "error" ? <LoadFailed what="voice notes" href="/learn/voice" />
        : (
          <>
            <section aria-labelledby="for-you">
              <SectionTitle icon="speaker"><span id="for-you">For you</span></SectionTitle>
              {incoming.length === 0 ? (
                <EmptyState title="No voice notes yet" body={<>When your coach sends you a note, it shows here. Give them your member number{me ? <>: <span className="font-semibold">{me.memberNo}</span></> : null}.</>} />
              ) : (
                <ul className="grid gap-4">
                  {incoming.map((n) => (
                    <li key={n.id} className="grid gap-2">
                      <p className="flex flex-wrap items-center gap-2 text-[14.5px] text-muted">
                        From {n.other_name} · {when(n.created_at)} · {formatSeconds(n.seconds)}
                        {!n.played_at && <Badge tone="teal">New</Badge>}
                      </p>
                      {links[n.file_path]
                        ? <VoiceNotePlayer id={n.id} src={links[n.file_path]} title={n.title} mine={false} />
                        : <p className="notice">&ldquo;{n.title}&rdquo; can&rsquo;t be played right now.</p>}
                      <form action={deleteVoiceNote} className="justify-self-start">
                        <input type="hidden" name="id" value={n.id} />
                        <ConfirmButton label="Delete" confirmLabel="Tap again to delete" className={buttonClass("ghost", "sm", "text-error")} />
                      </form>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section aria-labelledby="send">
              <SectionTitle icon="speaker"><span id="send">Send a note to a rider</span></SectionTitle>
              <Card><VoiceRecorder /></Card>
            </section>

            {sent.length > 0 && (
              <section aria-labelledby="sent">
                <SectionTitle><span id="sent">Sent</span></SectionTitle>
                <ul className="grid gap-3">
                  {sent.map((n) => (
                    <li key={n.id} className="grid gap-2">
                      <p className="text-[14.5px] text-muted">To {n.other_name}{n.other_member_no ? ` (#${n.other_member_no})` : ""} · {when(n.created_at)} · {n.played_at ? "Played" : "Not played yet"}</p>
                      {sentLinks[n.file_path] ? <VoiceNotePlayer id={n.id} src={sentLinks[n.file_path]} title={n.title} mine /> : <p className="font-semibold long-text">{n.title}</p>}
                      <form action={deleteVoiceNote} className="justify-self-start">
                        <input type="hidden" name="id" value={n.id} />
                        <ConfirmButton label="Delete for both of you" confirmLabel="Tap again to delete" className={buttonClass("ghost", "sm", "text-error")} />
                      </form>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
    </div>
  );
}
