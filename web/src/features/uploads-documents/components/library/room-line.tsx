import Link from "next/link";
import type { T } from "@core/i18n/index";
import { roomUsed } from "../../domain/library";
import type { Room } from "../../services/library";

const GB = 1024 ** 3;
const MB = 1024 ** 2;
const FULL = 100;
const size = (n: number) => (n >= GB ? `${(n / GB).toFixed(1)} GB` : `${Math.ceil(n / MB)} MB`);

/** How much room the member's files take, against what their plan holds. */
export function RoomLine({ room, t }: { room: Room | null; t: T }) {
  if (!room) return null;
  const used = roomUsed(room.used_bytes, room.limit_gb);
  return (
    <div className="mt-6 grid gap-2 text-[15px] text-muted">
      <p id="papers-room">{used ? t("papers.roomOf", { used: size(room.used_bytes), all: `${room.limit_gb} GB`, n: room.files }) : t("papers.room", { used: size(room.used_bytes), n: room.files })}</p>
      {used && <progress aria-labelledby="papers-room" value={used.percent} max={FULL} className="h-2 w-full max-w-[360px] accent-teal" />}
      {used?.full && <p className="text-ink">{t("papers.roomFull")} <Link href="/plans" className="font-semibold text-teal underline">{t("papers.seePlans")}</Link></p>}
    </div>
  );
}
