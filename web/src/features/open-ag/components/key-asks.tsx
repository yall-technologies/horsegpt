import { Field as Box, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { Button } from "@core/ui/button";
import { answerKey } from "../actions/answer-key";
import { FIELD } from "../config/limits";
import { loadAsks } from "../services/load-asks";
import { CARD, NotLoaded } from "./bits";

/** Admins answer asks for a partner key here. Nothing shows for anyone else. */
export async function KeyAsks() {
  const d = await loadAsks();
  if (!d) return null;
  return (
    <section className="grid gap-3" aria-labelledby="key-asks"><h2 id="key-asks">Admin: asks for a partner key</h2>
      {d.failed && <NotLoaded />}
      {d.asks.length === 0 ? <p className="text-muted">Nobody is waiting for an answer.</p> : <ul className="grid gap-3">{d.asks.map((a) => (
        <li key={a.id} className={CARD}>
          <p className="font-semibold long-text">{a.app_name}</p>
          <p className="text-[15px] text-muted"><span>Asked by</span> <span className="long-text">{d.names.get(a.owner_id)}</span></p>
          <p className="whitespace-pre-line long-text">{a.what_for}</p>
          <ActionForm action={answerKey} submit="Say no" variant="secondary" hidden={{ id: a.id }} extraButtons={<Button type="submit" name="yes" value="1">Say yes</Button>}>
            <Box label="Why" htmlFor={`why-${a.id}`} hint="The member reads this, and it's kept in the admin log."><TextInput id={`why-${a.id}`} name="note" required maxLength={FIELD.note} /></Box>
          </ActionForm>
        </li>
      ))}</ul>}
    </section>
  );
}
