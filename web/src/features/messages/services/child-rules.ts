import "server-only";
import { rows } from "./rows";
import type { ChildRules } from "../domain/types";

export const childRules = async (teen: string) => (await rows<ChildRules>("guardian_msg_rules", { p_teen: teen })).rows[0] ?? null;
