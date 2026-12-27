import { Field as Box, TextArea, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { Day, Due } from "@/components/land/day-words";
import { MoreBox } from "@core/ui/more-box";
import { checkIn } from "../actions/check-in";
import { FIELD } from "../config/limits";
import type { OneHorse } from "../services/load-horse";

/** The next day to look in on a horse, and the form that writes down how it's doing. */
export function HorseChecks({ one }: { one: OneHorse }) {
  const { h, today } = one, due = h.next_check_on && !h.check_done_at ? h.next_check_on : null;
  if (h.stage === "passed") return null;
  return (
    <section className="grid gap-3" aria-labelledby="checks"><h2 id="checks">Check-ins</h2>
      {due ? <p><span className="text-muted">Next check:</span> <Day on={due} today={today} /> · <Due on={due} today={today} /></p> : <p className="text-muted">No check-in is planned.</p>}
      {one.mayEdit && <MoreBox title="Write a check-in">
        <ActionForm action={checkIn} submit="Save the check-in" hidden={{ id: h.id }} className="gap-4">
          <Box label="How the horse is doing" htmlFor="check-body"><TextArea id="check-body" name="body" maxLength={FIELD.note} /></Box>
          <Box label="Next day to check" htmlFor="check-next" hint="Leave it blank if no more checks are needed."><TextInput id="check-next" type="date" name="next_check_on" /></Box>
        </ActionForm>
      </MoreBox>}
    </section>
  );
}
