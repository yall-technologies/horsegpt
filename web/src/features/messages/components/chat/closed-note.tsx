import { whyClosed } from "../../domain/error-text";
import type { ChatHead } from "../../domain/types";
import { MessagePageButton } from "../pages/message-page-button";

/** Why nobody can write here now, and the way on when the page has someone new. */
export function ClosedNote({ head, code }: { head: ChatHead; code: string }) {
  return (
    <div role="status" className="notice flex flex-wrap items-center gap-3">
      <p className="min-w-0 flex-1">{whyClosed(code)}</p>
      {code === "page_moved" && head.page_id && head.title === head.page_name ? <MessagePageButton page={head.page_id} /> : null}
    </div>
  );
}
