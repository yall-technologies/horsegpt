import "server-only";
import type { PageUpdate } from "../domain/types";
import { rows } from "./rows";

export const pageUpdates = (page: string | null = null) => rows<PageUpdate>("page_updates", { p_page: page });
