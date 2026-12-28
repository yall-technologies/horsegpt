import "server-only";
import { send } from "./call";

/** Changes the facts on a business page. Only the boxes given are changed. */
export const savePage = (page: string, p: Record<string, unknown>) => send("biz_save", { p_page: page, p });
/** Adds or changes one thing in a list on the page: a service, photo, place, paper, deal or travel day. */
export const putOnPage = (page: string, kind: string, p: Record<string, unknown>) => send<string>("biz_put", { p_page: page, p_kind: kind, p });
