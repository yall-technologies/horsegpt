import "server-only";
import type { LinkKind } from "../domain/links";
import { ask } from "./call";

export type PageLink = { id: string; kind: LinkKind; label: string; url: string };
export const linkList = (owner: string, page: string | null) => ask<PageLink>("link_list", { p_owner: owner, p_page: page });
