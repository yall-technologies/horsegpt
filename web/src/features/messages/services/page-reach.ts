import "server-only";
import { pageRows } from "./page-call";

// How many followers each update reached in the app and by text (horsegpt.page_update_reach; page team only).
export type PageReach = { message_id: string; in_app_count: number; text_count: number; sent_at: string };

export const pageReach = (page: string) => pageRows<PageReach>("page_update_reach", page);
