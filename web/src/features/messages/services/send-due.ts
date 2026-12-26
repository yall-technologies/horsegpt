import "server-only";
import { rows } from "./rows";

/** Sends whatever is due. Any Messages screen asks, so nothing waits on its sender being online. */
export const sendDue = async () => { await rows("msg_later_run", {}); };
