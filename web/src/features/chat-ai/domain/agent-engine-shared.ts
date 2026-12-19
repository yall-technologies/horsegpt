import "server-only";

// Runs "do it for me" actions and keeps the activity log (table horsegpt.agent_actions, migration
// 20261217120000_horsegpt_agent_actions.sql). The log is the member's own: row security lets them see and
// change only their rows, and the database only allows pending -> done/cancelled/failed and done -> undone.

export type LogRow = {
  id: string; action: string; risk: "auto" | "confirm"; status: "pending" | "done" | "undone" | "cancelled" | "failed";
  summary: string; args: Record<string, unknown>; result: Record<string, unknown> | null; error: string | null;
  created_at: string; decided_at: string | null; undone_at: string | null; conversation_id: string | null;
};

export const CARD_PREFIX = "/ai/do/";

export const COLS = "id,action,risk,status,summary,args,result,error,created_at,decided_at,undone_at,conversation_id";


export type Outcome = { ok: boolean; message: string; link?: string };
