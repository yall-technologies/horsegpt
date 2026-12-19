"use client";
import { useEffect, useState } from "react";
import { Button } from "@core/ui";
import { toRemove, type OfflineCard } from "../domain/offline-video";
import { listOffline, removeOffline } from "./offline-store";
import { stillVisibleAction } from "./video-actions";
import { VideoPlayer } from "./video-player";
import { OFFLINE_CHANGED, offlineChanged } from "./use-offline-copy";

// "On this phone": every video this member saved, playable with no signal. With signal, videos that were deleted or
// hidden since leave the phone.
export function OfflineList({ member }: { member: string }) {
  const [cards, setCards] = useState<OfflineCard[] | null>(null);
  useEffect(() => {
    let live = true;
    const load = async () => {
      let list = await listOffline(member);
      if (navigator.onLine && list.length) {
        const visible = await stillVisibleAction(list.map((c) => c.id)).catch(() => null);
        if (visible) {
          const gone = toRemove(list.map((c) => c.id), visible);
          await Promise.all(gone.map((id) => removeOffline(member, id)));
          list = list.filter((c) => !gone.includes(c.id));
        }
      }
      if (live) setCards(list);
    };
    void load();
    const reload = () => { void load(); };
    window.addEventListener(OFFLINE_CHANGED, reload);
    window.addEventListener("online", reload);
    return () => { live = false; window.removeEventListener(OFFLINE_CHANGED, reload); window.removeEventListener("online", reload); };
  }, [member]);
  if (cards === null) return <p className="text-muted">Looking on this phone…</p>;
  if (!cards.length) return <p className="text-muted">Nothing saved yet. Open a video and tap Save for offline.</p>;
  return (
    <ul className="grid gap-4">
      {cards.map((c) => (
        <li key={c.id} className="grid gap-2 rounded-[16px] border border-line bg-card p-3">
          <VideoPlayer member={member} v={{ ...c, url: null, sound: null, label: c.title }} />
          <div className="flex items-center justify-between gap-2">
            <p className="font-semibold">{c.title}</p>
            <Button type="button" icon="trash" onClick={() => void removeOffline(member, c.id).then(offlineChanged)}>Remove</Button>
          </div>
        </li>
      ))}
    </ul>
  );
}
