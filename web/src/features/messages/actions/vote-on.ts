"use server";
import type { Result } from "../domain/types";
import { ask } from "../services/ask";

const TRY_AGAIN = "That didn't save. Try again.";

export const voteOn = async (id: string, choice: number, on: boolean): Promise<Result> => ask("msg_vote", { p_id: id, p_choice: choice, p_on: on }, TRY_AGAIN);
