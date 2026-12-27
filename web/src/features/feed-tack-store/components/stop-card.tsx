import { ActionForm } from "@/components/community/action-form";
import { dollars, facts } from "@core/forms/show";
import { Badge, Icon, Photo } from "@core/ui";
import { MoreBox } from "@core/ui/more-box";
import { SureForm } from "@core/ui/sure-form";
import { shiftStop } from "../actions/shift-stop";
import type { Stop } from "../domain/types";
import { CARD, linkClass } from "./counter-frame";
import { DoneForm, MissedForm } from "./stop-forms";

/** Opens the phone's own maps app at the pin, or at the address when there is none. */
const driveTo = (s: Stop) => `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(s.lat !== null && s.lng !== null ? `${s.lat},${s.lng}` : s.ship_to ?? "")}`;

export function StopCard({ s, nth, first, last, userId, proof }: { s: Stop; nth: number; first: boolean; last: boolean; userId: string; proof: string | null }) {
  const done = s.done_at !== null, open = !done && !s.missed;
  const move = (by: "up" | "down", words: string) => <ActionForm key={`${by}-${s.place}`} action={shiftStop} variant="ghost" submit={words} hidden={{ stop: s.id, by }} />;
  return (
    <li className={CARD}>
      <div className="flex flex-wrap items-center gap-2"><h3 className="min-w-0 flex-1 basis-40 text-[17px] long-text"><span className="num">{nth}.</span> {s.buyer}</h3><Badge tone={done ? "ok" : s.missed ? "warn" : s.status === "sent" ? "teal" : "neutral"}>{done ? "Delivered" : s.missed ? "Not delivered" : s.status === "sent" ? "On the truck" : "To load"}</Badge></div>
      <p className="whitespace-pre-line long-text" data-no-translate>{s.ship_to}</p>
      <p className="long-text">{s.items}</p>
      <p className="text-[15px] text-muted">{facts(`Order ${s.number}`, dollars(s.total_cents), s.on_account ? "On their house account" : s.paid ? "Paid" : "Not paid yet")}</p>
      {s.order_note && <p className="whitespace-pre-line text-[15px] long-text"><span>Note:</span> {s.order_note}</p>}
      {s.missed && <p className="font-semibold long-text">{s.missed}</p>}
      {s.note && <p className="text-[15px] long-text">{s.note}</p>}
      {proof && <Photo src={proof} alt={`Where order ${s.number} was left`} loading="lazy" className="h-48 w-full rounded-[10px] object-cover" />}
      {open && (
        <>
          <p><a href={driveTo(s)} target="_blank" rel="noopener noreferrer" className={`${linkClass} gap-2`}><Icon name="pin" />Directions</a></p>
          <MoreBox title="I delivered it"><DoneForm stop={s.id} userId={userId} /></MoreBox>
          <MoreBox title="I couldn't deliver it"><MissedForm stop={s.id} /></MoreBox>
          <div className="flex flex-wrap items-start gap-2">{!first && move("up", "Earlier")}{!last && move("down", "Later")}<SureForm action={shiftStop} hidden={{ stop: s.id, by: "off" }} label="Take it off this day" sure="Tap again to take it off" /></div>
        </>
      )}
    </li>
  );
}
