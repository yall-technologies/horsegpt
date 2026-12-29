import "server-only";
import type { ChatHead } from "../domain/types";
import { photoLinks } from "./photos";
import { rows } from "./rows";

export const chatHead = async (chat: string) => {
  const r = await rows<ChatHead>("msg_head", { p_chat: chat });
  return { state: r.state, head: (await photoLinks(r.rows))[0] ?? null };
};
