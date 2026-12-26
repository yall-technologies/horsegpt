import { dayOf } from "@core/desk/days";
import { DeskForm } from "@core/desk/desk-form";
import { LongField } from "@core/desk/fields";
import { Fold, Part, Rows } from "@core/desk/bits";
import { sendUpdate } from "../actions/send-update";
import { updates } from "../data/updates";

const UPDATE_MAX = 3000;

/** News for families, with the box a leader writes it in. */
export async function UpdateList({ group, campId, leads, tz }: { group: string; campId: string | null; leads: boolean; tz: string }) {
  const news = await updates(group, campId);
  return (
    <Part id="news" title="Updates">
      {news.state === "error" ? <p role="alert" className="error-box">Updates didn&rsquo;t load. Reload the page to try again.</p>
        : news.rows.length === 0 ? <p className="text-muted">{leads ? "Nothing sent yet. Write one below and families are told." : "Nothing sent yet. News from the leaders shows here."}</p>
        : <Rows label="Updates">{news.rows.map((u) => <li key={u.id} className="grid gap-1 p-4"><p className="whitespace-pre-wrap long-text">{u.body}</p><p className="text-[14.5px] text-muted">{dayOf(u.created_at, tz)}</p></li>)}</Rows>}
      {leads && <Fold title="Send an update"><DeskForm action={sendUpdate} submit="Send to families" hidden={{ group, camp: campId ?? undefined }}><LongField name="body" label="What to tell them" hint="Leave out health details and anything private." max={UPDATE_MAX} required /></DeskForm></Fold>}
    </Part>
  );
}
