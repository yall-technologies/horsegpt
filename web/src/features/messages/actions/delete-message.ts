"use server";
import type { Result } from "../domain/types";
import { ask } from "../services/ask";

export const deleteMessage = async (id: string): Promise<Result> => ask("msg_delete", { p_id: id }, "It's still there. Try again.");
