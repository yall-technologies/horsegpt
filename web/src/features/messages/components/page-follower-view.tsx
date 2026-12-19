import { ButtonLink, EmptyState, buttonClass } from "@core/ui";
import { LoadFailed } from "@/components/social/states";
import { textOptinAction } from "../actions/text-optin-action";
import { listMessages } from "../services/list-messages";
import { openPageChat } from "../services/open-page-chat";
import { textOptinState } from "../services/text-optin-state";
import { threadPageSize } from "../services/thread-page-size";
import { UpdateList } from "./update-list";

// M10: a follower reads a page's updates, replies privately, and says yes or stop to texts.
export async function PageFollowerView({ page, name }: { page: string; name: string }) {
  const t = await openPageChat("channel", page);
  const reply = <ButtonLink href={`/messages/p/${page}/reply`} variant="secondary" icon="envelope">Reply to {name}</ButtonLink>;
  if (!t.ok) {
    return (
      <div className="mx-auto grid max-w-[760px] gap-3">
        <h1 className="text-[24px]">{name}</h1>
        <EmptyState icon="envelope" title={`Follow ${name} to read its updates`} body={t.error} />
        <div>{reply}</div>
      </div>
    );
  }
  const [msgs, optin] = await Promise.all([listMessages(t.data, null, await threadPageSize()), textOptinState(page)]);
  const o = optin.rows[0];
  return (
    <div className="mx-auto grid max-w-[760px] gap-3">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="min-w-0 flex-1 truncate text-[24px]">{name}</h1>
        {reply}
      </header>
      {o && (
        <form action={textOptinAction} className="grid gap-2 rounded-[16px] border border-line bg-card p-3">
          <input type="hidden" name="page" value={page} /><input type="hidden" name="on" value={o.texts_on ? "0" : "1"} />
          <p className="text-[15px]">{o.texts_on ? `${name} can text you its updates.` : o.consent_text}</p>
          <button type="submit" className={buttonClass("secondary", "md", "min-h-12 justify-self-start")}>{o.texts_on ? "Stop texts" : "Text me updates"}</button>
        </form>
      )}
      {msgs.state === "error" ? <LoadFailed what="the updates" href={`/messages/p/${page}`} />
        : <UpdateList rows={msgs.rows} empty={`No updates from ${name} yet.`} />}
    </div>
  );
}
