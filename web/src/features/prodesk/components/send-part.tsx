import Link from "next/link";
import { Part } from "@core/desk/bits";
import { DeskForm } from "@core/desk/desk-form";
import { sendVisit } from "../actions/send-visit";
import type { Visit } from "../domain/types";

const STATE: Record<Visit["sent"], string> = {
  no: "Not sent yet.",
  asked: "Waiting for the owner to say yes. It goes on their horse when they do.",
  yes: "On the owner's horse. It can't be changed now.",
  refused: "The owner said no to this one.",
};

function Body({ visit, page, linked }: { visit: Visit; page: string; linked: boolean }) {
  if (visit.sent === "yes") return <p>{STATE.yes}</p>;
  if (!linked) return <p>To send it, first link this horse to the owner&rsquo;s horse. <Link href={`/pro/horses/${visit.pro_horse_id}?page=${page}`}>Open the horse</Link></p>;
  return (
    <>
      <p>{STATE[visit.sent]}</p>
      <p className="text-muted">The first time, the owner is asked. A yes covers later visits for this horse too, for a set time. They see the work, what you found, what it means and what&rsquo;s next. What the owner said and your price stay with you.</p>
      <DeskForm action={sendVisit} submit="Send to the owner" hidden={{ visit: visit.id }} />
    </>
  );
}

export const SendPart = ({ visit, page, linked, on }: { visit: Visit; page: string; linked: boolean; on: boolean }) => (
  <Part id="send" title="Send to the owner">
    {on ? <Body visit={visit} page={page} linked={linked} /> : <p className="notice">This part is switched off right now. What you saved is kept.</p>}
  </Part>
);
