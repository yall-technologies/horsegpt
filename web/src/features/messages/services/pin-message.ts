import "server-only";
import { call } from "./call";

// Pin for everyone in the conversation (horsegpt.dm_pin; the cap is an Admin setting).
export const pinMessage = (id: string, on: boolean) => call<null>("dm_pin", { p_message: id, p_on: on });
