import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Icon, PageHeader } from "@core/ui";
import { socialSwitch } from "../../config/switches";
import { socialLimits } from "../../config/limits";
import { rooms } from "../plus-data";
import { RoomForm } from "../plus-forms";

export const liveRoomsMetadata: Metadata = { title: "Audio rooms" };

// Audio-only rooms with hosts, speakers and listeners (W41).
export async function LiveRoomsScreen() {
  if (!(await socialSwitch("social_audio_rooms"))) notFound();
  const list = await rooms((await socialLimits()).social_feed_page_size);
  return (
    <div className="mx-auto grid max-w-[680px] gap-5">
      <Link href="/live" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Live</Link>
      <PageHeader title="Audio rooms" sub="Talk it through out loud. Raise your hand to speak." />
      {list.state === "error" ? <p className="text-muted">Rooms didn&rsquo;t load. Reload to try again.</p>
        : list.rows.length === 0 ? <p className="text-muted">No rooms open right now. Open one.</p>
        : <ul className="grid gap-2">{list.rows.map((r) => (
          <li key={r.id}><Link href={`/live/rooms/${r.id}`} className="grid min-h-12 gap-1 rounded-[16px] border border-line bg-card p-4 no-underline">
            <span className="font-semibold text-ink">{r.title}</span>{r.about && <span className="text-muted long-text">{r.about}</span>}
          </Link></li>
        ))}</ul>}
      <RoomForm />
    </div>
  );
}
