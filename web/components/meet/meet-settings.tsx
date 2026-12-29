import { appSwitch } from "@core/switches/app-switch";
import { myMeetCard } from "@/lib/data/meet";
import { MeetDeleteForm, MeetOffForm } from "./meet-form";

/** The way out of Meet while Admin has it turned off. Shows only to a member with a saved card; with Meet on, its own page does this. */
export async function MeetSettings() {
  const [open, card] = await Promise.all([appSwitch("app_meet"), myMeetCard()]);
  if (open || !card) return null;
  return (
    <section id="meet" aria-labelledby="h-meet" className="grid scroll-mt-20 gap-4 rounded-[16px] border border-line bg-card p-4 md:p-6">
      <h2 id="h-meet">Meet horse people</h2>
      <p>{card.is_on ? "Meet is turned off right now, so other members can't see your card. You can still leave." : "You left Meet. Your card is saved, and other members can't see it."}</p>
      {card.is_on && <MeetOffForm label="Leave Meet" />}
      <div className="grid gap-2">
        <MeetDeleteForm />
        <p className="text-[15px] text-muted">Deleting also removes who you said Interested or Pass to. Your chats stay in Messages.</p>
      </div>
    </section>
  );
}
