import "server-only";
import { pageRows } from "./page-call";

// Followers and how many of them can be texted (horsegpt.page_channel_counts). Empty when the member isn't on the team.
export type PageCounts = { followers: number; text_optins: number };

export const pageCounts = (page: string) => pageRows<PageCounts>("page_channel_counts", page);
