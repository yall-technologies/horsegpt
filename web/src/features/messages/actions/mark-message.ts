"use server";
import type { Result } from "../domain/types";
import { ask } from "../services/ask";

const TRY_AGAIN = "That didn't save. Try again.";

export const markMessage = async (id: string, what: "saved" | "pinned", on: boolean): Promise<Result> => ask("msg_mark", { p_id: id, p_what: what, p_on: on }, TRY_AGAIN);
