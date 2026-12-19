import "server-only";
import { call } from "./call";

// My saved messages (horsegpt.dm_save); nobody else sees them.
export const saveMessage = (id: string, on: boolean) => call<null>("dm_save", { p_message: id, p_on: on });
