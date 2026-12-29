import type { supabaseServer } from "@core/supabase/server";
import type { DbFact } from "./wiki-db-core";
import type { Action, Citation } from "./chat-types";
import type { ReadPages } from "./pages-read";

export type Sb = Awaited<ReturnType<typeof supabaseServer>>;
export type { Action };
// question + background: the horse wiki saves pages while the answer is written. read: the pages themselves, so one job
// learns facts from them once the answer is finished and never slows it down (chat-route.ts).
export type WikiCtx = { question: string; conversationId: string | null; background: Promise<unknown>[]; read?: ReadPages[]; savedFirst?: boolean; webDown?: boolean; userId?: string | null };
// What every group of chat tools shares: the sign-in, the citation list, the action buttons and the wiki hooks.
export type ToolCtx = {
  sb: Sb; cite: (label: string, href: string) => number; keep: (facts: DbFact[]) => void;
  registryError: (e: unknown) => { error: string }; actions: Action[]; wiki?: WikiCtx; citations: Citation[];
};
