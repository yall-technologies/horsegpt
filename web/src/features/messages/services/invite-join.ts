import "server-only";
import { call } from "./call";

// Join a group chat through its link; the Group's own rule decides (horsegpt.dm_invite_join): active or requested.
export const inviteJoin = (token: string) => call<string>("dm_invite_join", { p_token: token });
