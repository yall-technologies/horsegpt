import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Icon, PageHeader } from "@core/ui";
import { getMe } from "@core/supabase/server";
import { isUuid } from "../../domain/social-core";
import { memberNames } from "../../people/member-names";
import { room, roomPeople } from "../plus-data";
import { Tap } from "../plus-forms";

export const liveRoomsIdMetadata: Metadata = { title: "Audio room" };
const ROLE = { host: "Hosts", speaker: "Speakers", listener: "Listening" } as const;

// One audio room. The audio itself comes from the audio provider once Admin switches one on.
export async function LiveRoomsIdScreen({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const [r, people, me] = await Promise.all([room(id), roomPeople(id), getMe()]);
  const rm = r.rows[0];
  if (!rm) notFound();
  const names = await memberNames(people.rows.map((p) => p.member));
  const mine = people.rows.find((p) => p.member === me?.userId);
  const host = mine?.role === "host";
  const ended = rm.status === "ended";
  return (
    <div className="mx-auto grid max-w-[680px] gap-5">
      <Link href="/live/rooms" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Audio rooms</Link>
      <PageHeader title={rm.title} sub={ended ? "This room has ended." : rm.about ?? "Open now"} />
      {!ended && <p className="notice">Audio starts when the room&rsquo;s sound service is switched on. Until then the room shows who&rsquo;s here and who wants to speak.</p>}
      {(["host", "speaker", "listener"] as const).map((role) => {
        const list = people.rows.filter((p) => p.role === role);
        return list.length > 0 && (
          <section key={role} className="grid gap-2"><h2>{ROLE[role]}</h2>
            <ul className="grid gap-1">{list.map((p) => (
              <li key={p.member} className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">{names.get(p.member)?.name ?? "Member"}</span>{p.hand_up && <span className="tag">Hand raised</span>}
                {host && !ended && p.role === "listener" && <Tap what="speaker" hidden={{ room: id, member: p.member }} label="Let them speak" />}
                {host && !ended && p.role === "speaker" && <Tap what="listener" hidden={{ room: id, member: p.member }} label="Back to listening" />}
              </li>
            ))}</ul>
          </section>
        );
      })}
      {!ended && me && (
        <div className="flex flex-wrap gap-2">
          {!mine ? <Tap what="join" hidden={{ room: id }} label="Join the room" primary />
            : <>{mine.role === "listener" && <Tap what={mine.hand_up ? "lower" : "hand"} hidden={{ room: id }} label={mine.hand_up ? "Lower hand" : "Raise hand"} />}
              {!host && <Tap what="leave" hidden={{ room: id }} label="Leave" />}
              {host && <Tap what="end_room" hidden={{ room: id }} label="End the room" />}</>}
        </div>
      )}
    </div>
  );
}
