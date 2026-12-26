import "server-only";
import type { FoundMessage } from "../domain/types";
import { rows } from "./rows";

export const findMessages = (q: string, chat: string | null = null) => rows<FoundMessage>("msg_search", { p_q: q, p_chat: chat });
