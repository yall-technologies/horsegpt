import "server-only";
import { call } from "./call";

export const deleteMessage = (id: string) => call<null>("dm_delete_message", { p_id: id });
