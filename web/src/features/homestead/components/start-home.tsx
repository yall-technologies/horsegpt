import { Field as Box, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { SureForm } from "@core/ui/sure-form";
import { answerHome } from "../actions/answer";
import { saveHome } from "../actions/save-home";
import { FIELD } from "../config/limits";

/** Households that asked the member to join. */
export function Asks({ asks }: { asks: { id: string; from: string }[] }) {
  if (!asks.length) return null;
  return (
    <ul className="grid gap-3" aria-label="Asked you to join">
      {asks.map((a) => (
        <li key={a.id} className="grid gap-2 rounded-[14px] border border-line bg-card px-4 py-3">
          <p><span className="font-semibold">{a.from}</span> <span>asked you to join their household.</span></p>
          <p className="text-[15px] text-muted">You would share lists, meals, chores and dates.</p>
          <div className="flex flex-wrap gap-2"><ActionForm action={answerHome} submit="Yes, join" hidden={{ id: a.id, yes: "1" }} /><ActionForm action={answerHome} submit="No thanks" variant="secondary" hidden={{ id: a.id }} /></div>
        </li>
      ))}
    </ul>
  );
}
/** Why a household the member is in doesn't open, and the way out of it. */
export function Shut({ ids }: { ids: string[] }) {
  if (!ids.length) return null;
  return (
    <ul className="grid gap-3" aria-label="Shut for now">
      {ids.map((id) => (
        <li key={id} className="grid gap-2 rounded-[14px] border border-line bg-card px-4 py-3">
          <p className="font-semibold">A household you&apos;re in is shut for now.</p>
          <p>Someone under 18 can only share a household with adults while their linked parent is in it. It opens again when the parent joins.</p>
          <SureForm action={answerHome} hidden={{ id }} label="Leave this household" sure="Tap again to leave" />
        </li>
      ))}
    </ul>
  );
}
export const StartHome = ({ first }: { first: boolean }) => (
  <section className="grid gap-3" aria-labelledby="start"><h2 id="start">{first ? "Start your household" : "Or start your own"}</h2>
    <ActionForm action={saveHome} submit="Start it">
      <Box label="What to call it" htmlFor="home-name" hint="Like Home, or The Ranch."><TextInput id="home-name" name="place_label" required maxLength={FIELD.name} /></Box>
    </ActionForm>
  </section>
);
