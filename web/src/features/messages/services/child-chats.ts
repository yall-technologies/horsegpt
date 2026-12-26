import "server-only";
import { rows } from "./rows";
import type { ChildChat } from "../domain/types";

export const childChats = (teen: string) => rows<ChildChat>("guardian_msg_chats", { p_teen: teen });
