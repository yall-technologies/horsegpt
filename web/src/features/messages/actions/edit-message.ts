"use server";
import type { Result } from "../domain/types";
import { ask } from "../services/ask";

const TRY_AGAIN = "That didn't save. Try again.";

export const editMessage = async (id: string, body: string): Promise<Result> => ask("msg_edit", { p_id: id, p_body: body }, TRY_AGAIN);
