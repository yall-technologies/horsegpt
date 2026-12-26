"use server";
import type { Result } from "../domain/types";
import { ask } from "../services/ask";

const TRY_AGAIN = "That didn't save. Try again.";

export const closePoll = async (id: string): Promise<Result> => ask("msg_close_poll", { p_id: id }, TRY_AGAIN);
