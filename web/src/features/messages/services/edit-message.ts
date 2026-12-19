import "server-only";
import { call } from "./call";

// Sender only; the old text is kept (horsegpt.dm_edit). The edit window is an Admin setting.
export const editMessage = (id: string, body: string) => call<null>("dm_edit", { p_message: id, p_body: body });
