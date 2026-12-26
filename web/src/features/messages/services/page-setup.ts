import "server-only";
import type { PageSetup } from "../domain/types";
import { rows } from "./rows";

export const pageSetup = async (page: string) => (await rows<PageSetup>("page_reply_setup_get", { p_page: page })).rows[0] ?? null;
