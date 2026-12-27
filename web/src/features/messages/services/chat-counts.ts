import "server-only";
import { rows } from "./rows";

type Counts = { chats: number; requests: number };

const NONE: Counts = { chats: 0, requests: 0 };

/** How many chats have something new, and how many requests wait. */
export const chatCounts = async (): Promise<Counts> => (await rows<Counts>("msg_unread")).rows[0] ?? NONE;
