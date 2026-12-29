import "server-only";
import type { Pulse } from "../domain/types";
import { rows } from "./rows";

export const chatPulse = async (chat: string): Promise<Pulse> => (await rows<Pulse>("msg_pulse", { p_chat: chat })).rows[0] ?? { changed_at: null, typing: [], other_read_at: null };
