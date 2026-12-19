import "server-only";
import { call } from "./call";

// Opens (or reuses) the private conversation with a member and returns its id. The database applies every rule
// (blocks, the minor rule, a parent's messages-off switch) and the refusal comes back as a plain sentence.
export const openThread = (userId: string) => call<string>("dm_open", { p_user: userId });
