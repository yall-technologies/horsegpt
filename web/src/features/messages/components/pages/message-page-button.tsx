import { Button } from "@core/ui";
import { readLiveFlag } from "@core/policy/live-flag";
import { openPageChat } from "../../actions/open-page-chat";

/** "Message" on a farm or business page. Hidden while Admin has page messages off. */
export async function MessagePageButton({ page }: { page: string }) {
  if (!(await readLiveFlag("page_messages"))) return null;
  return <form action={openPageChat}><input type="hidden" name="page" value={page} /><Button type="submit" icon="envelope">Message</Button></form>;
}
