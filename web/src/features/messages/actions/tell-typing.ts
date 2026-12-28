"use server";
import { ask } from "../services/ask";

export const tellTyping = async (chat: string): Promise<void> => { await ask("msg_typing", { p_chat: chat }); };
