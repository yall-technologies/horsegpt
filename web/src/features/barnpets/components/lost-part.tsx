import { Field as Box, TextArea, TextInput } from "@/components/care/fields";
import { Day } from "@/components/land/day-words";
import { ActionForm } from "@/components/community/action-form";
import { StateSelect } from "@/components/community/bits";
import { ymdIn } from "@/lib/care-dates";
import { facts } from "@core/forms/show";
import { ButtonLink } from "@core/ui/button";
import { MoreBox } from "@core/ui/more-box";
import { lostOrFound } from "../actions/lost-found";
import { FIELD } from "../config/limits";
import { isLost } from "../domain/pet-days";
import type { OnePet } from "../services/load-pet";

/** Where a lost pet was last seen, and how to tell its owner. For its own people: mark it lost, or home again. */
export function LostPart({ one }: { one: OnePet }) {
  const { p, today, tz, mayEdit, mine, tell } = one;
  if (!isLost(p)) {
    if (!mayEdit || p.status !== "active" || p.passed_on) return null;
    return (
      <MoreBox title="It's lost">
        <ActionForm action={lostOrFound} submit="Put it on the lost list" hidden={{ id: p.id }} className="gap-4">
          <p>Every member can see its page and photo while it&apos;s on the list, even if the page is private.</p>
          <Box label="Where it was last seen" htmlFor="lost-place"><TextInput id="lost-place" name="lost_place" required maxLength={FIELD.place} /></Box>
          <StateSelect name="lost_state" defaultValue={p.lost_state} />
          <Box label="What would help someone find it" htmlFor="lost-note" hint="Its collar, what it's scared of, how to catch it."><TextArea id="lost-note" name="lost_note" maxLength={FIELD.note} /></Box>
        </ActionForm>
      </MoreBox>
    );
  }
  return (
    <section className="grid gap-3 rounded-[14px] border border-error-line bg-error-soft px-4 py-3" aria-labelledby="lost"><h2 id="lost">Lost</h2>
      <p className="font-semibold long-text">{facts(p.lost_place, p.lost_state)}</p>
      {p.lost_at && <p><span>Lost since</span> <Day on={ymdIn(p.lost_at, tz)} today={today} /></p>}
      {p.lost_note && <p className="whitespace-pre-line long-text">{p.lost_note}</p>}
      {tell && <ButtonLink href={`/messages/new?to=${tell.user_id}`} variant="primary" icon="envelope" className="justify-self-start">{tell.is_parent ? "Tell the owner's parent you've seen it" : "Tell the owner you've seen it"}</ButtonLink>}
      {!mine && !tell && <p>Its owner can&apos;t get messages from you here.</p>}
      {mayEdit && <ActionForm action={lostOrFound} submit="It's home" hidden={{ id: p.id, found: "1" }} />}
    </section>
  );
}
