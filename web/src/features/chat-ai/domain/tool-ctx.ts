import type { supabaseServer } from "@core/supabase/server";
import type { DbFact } from "./wiki-db-core";
import type { Citation } from "./chat-tools-shared";

export type Sb = Awaited<ReturnType<typeof supabaseServer>>;
export type Action = { label: string; href: string };
// question + background: the horse wiki saves pages and learns facts after the answer (route.ts waits for them).
export type WikiCtx = { question: string; conversationId: string | null; background: Promise<unknown>[]; savedFirst?: boolean; userId?: string | null };
// What every group of chat tools shares: the sign-in, the citation list, the action buttons and the wiki hooks.
export type ToolCtx = {
  sb: Sb; cite: (label: string, href: string) => number; keep: (facts: DbFact[]) => void;
  registryError: (e: unknown) => { error: string }; actions: Action[]; wiki?: WikiCtx; citations: Citation[];
};
