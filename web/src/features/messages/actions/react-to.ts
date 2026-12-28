"use server";
import type { Result } from "../domain/types";
import { ask } from "../services/ask";

const TRY_AGAIN = "That didn't save. Try again.";

export const reactTo = async (id: string, kind: string): Promise<Result> => ask("msg_react", { p_id: id, p_kind: kind }, TRY_AGAIN);
