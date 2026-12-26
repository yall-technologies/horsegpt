import "server-only";
import type { LaterItem } from "../domain/types";
import { rows } from "./rows";

export const laterItems = (chat: string | null = null) => rows<LaterItem>("msg_later_list", { p_chat: chat });
