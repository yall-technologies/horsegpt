import "server-only";
import { ask } from "./call";

export type Note = { id: string; body: string; source_url: string | null; mine: boolean; my_vote: boolean | null; shows: boolean; staff: boolean; created_at: string };
export const noteCards = (post: string) => ask<Note>("note_cards", { p_post: post });
