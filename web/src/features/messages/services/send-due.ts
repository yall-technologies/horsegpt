import "server-only";
import { rows } from "./rows";

/** Sends whatever is due. The timed jobs do this every 5 minutes; an open Messages screen asks too, so it still happens when they are off. */
export const sendDue = async () => { await rows("msg_later_run", {}); };
