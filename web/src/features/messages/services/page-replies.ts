import "server-only";
import type { PageReply } from "../domain/types";
import { rows } from "./rows";

export const pageReplies = async (page: string) => (await rows<PageReply>("page_reply_list", { p_page: page })).rows;
