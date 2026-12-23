import "server-only";
import { scrubPii } from "@core/ai/pii-scrub";
import { supabaseService } from "@core/supabase/service";

const DEFAULT_CHAT_LIMIT = 40;
const MAX_CHAT_LIMIT = 100;
const USAGE_ROW_LIMIT = 120;
const TRANSCRIPT_MESSAGE_LIMIT = 200;

export type AdminChatConversation = {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  incognito: boolean;
  failedCalls: number;
  totalCalls: number;
  lastModel: string | null;
  lastOutcome: string | null;
};

export type AdminChatMessage = {
  id: string;
  conversationId: string;
  role: string;
  content: string;
  model: string | null;
  createdAt: string;
  piiRedacted: boolean;
};

export type AdminAiUsageRecord = {
  id: string;
  conversationId: string | null;
  userId: string | null;
  job: string;
  provider: string;
  model: string;
  outcome: string;
  ms: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  createdAt: string;
};

export type AdminAiChatsPayload = {
  ok: boolean;
  error: string | null;
  redacted: boolean;
  failedOnly: boolean;
  conversations: AdminChatConversation[];
  selectedConversationId: string | null;
  messages: AdminChatMessage[];
  usageRecords: AdminAiUsageRecord[];
};

export type AdminAiChatsQuery = {
  conversationId?: string | null;
  failedOnly?: boolean;
  redact?: boolean;
  limit?: number;
};

function clampLimit(raw?: number): number {
  if (!raw || Number.isNaN(raw)) return DEFAULT_CHAT_LIMIT;
  return Math.max(1, Math.min(MAX_CHAT_LIMIT, Math.trunc(raw)));
}

function maybeRedact(text: string, redact: boolean): { text: string; redacted: boolean } {
  if (!redact) return { text, redacted: false };
  const scrubbed = scrubPii(text);
  return { text: scrubbed.text, redacted: scrubbed.warned };
}

export async function readAdminAiChats(query: AdminAiChatsQuery = {}): Promise<AdminAiChatsPayload> {
  const redact = query.redact !== false;
  const failedOnly = Boolean(query.failedOnly);
  const limit = clampLimit(query.limit);
  const sb = supabaseService();
  if (!sb) {
    return {
      ok: false,
      error: "SUPABASE_SECRET_KEY is not configured.",
      redacted: redact,
      failedOnly,
      conversations: [],
      selectedConversationId: null,
      messages: [],
      usageRecords: [],
    };
  }
  const lockbox = sb.schema("horsegpt_lockbox");
  const usageQuery = sb
    .from("ai_usage")
    .select("id, conversation_id, user_id, job, provider, model, outcome, ms, input_tokens, output_tokens, cost_usd, created_at")
    .order("created_at", { ascending: false })
    .limit(USAGE_ROW_LIMIT);
  const [convRes, usageRes] = await Promise.all([
    lockbox
      .from("conversations")
      .select("id, title, created_at, updated_at, incognito")
      .order("updated_at", { ascending: false })
      .limit(limit),
    failedOnly ? usageQuery.eq("outcome", "failed") : usageQuery,
  ]);
  const rawUsage = (usageRes.data ?? []) as {
    id: string;
    conversation_id: string | null;
    user_id: string | null;
    job: string;
    provider: string;
    model: string;
    outcome: string;
    ms: number;
    input_tokens: number;
    output_tokens: number;
    cost_usd: number;
    created_at: string;
  }[];
  const usageRecords: AdminAiUsageRecord[] = rawUsage.map((u) => ({
    id: u.id,
    conversationId: u.conversation_id,
    userId: u.user_id,
    job: u.job,
    provider: u.provider,
    model: u.model,
    outcome: u.outcome,
    ms: u.ms,
    inputTokens: u.input_tokens,
    outputTokens: u.output_tokens,
    costUsd: u.cost_usd,
    createdAt: u.created_at,
  }));
  const usageByConv = new Map<string, { failed: number; total: number; lastModel: string | null; lastOutcome: string | null }>();
  for (const row of usageRecords) {
    if (!row.conversationId) continue;
    const prev = usageByConv.get(row.conversationId) ?? { failed: 0, total: 0, lastModel: row.model, lastOutcome: row.outcome };
    prev.total += 1;
    if (row.outcome === "failed") prev.failed += 1;
    usageByConv.set(row.conversationId, prev);
  }
  const rawConvs = (convRes.data ?? []) as {
    id: string;
    title: string | null;
    created_at: string;
    updated_at: string;
    incognito?: boolean;
  }[];
  let conversations: AdminChatConversation[] = rawConvs.map((c) => {
    const stats = usageByConv.get(c.id);
    const titleOut = maybeRedact(c.title ?? "Untitled chat", redact);
    return {
      id: c.id,
      title: titleOut.text,
      createdAt: c.created_at,
      updatedAt: c.updated_at,
      incognito: Boolean(c.incognito),
      failedCalls: stats?.failed ?? 0,
      totalCalls: stats?.total ?? 0,
      lastModel: stats?.lastModel ?? null,
      lastOutcome: stats?.lastOutcome ?? null,
    };
  });
  if (failedOnly) {
    conversations = conversations.filter((c) => c.failedCalls > 0);
  }
  const selectedId = query.conversationId || conversations[0]?.id || null;
  let messages: AdminChatMessage[] = [];
  if (selectedId) {
    const msgRes = await lockbox
      .from("messages")
      .select("id, conversation_id, role, content, model, created_at")
      .eq("conversation_id", selectedId)
      .order("created_at", { ascending: true })
      .limit(TRANSCRIPT_MESSAGE_LIMIT);
    const rawMsgs = (msgRes.data ?? []) as {
      id: string;
      conversation_id: string;
      role: string;
      content: string | null;
      model: string | null;
      created_at: string;
    }[];
    messages = rawMsgs.map((m) => {
      const cleaned = maybeRedact(m.content ?? "", redact);
      return {
        id: m.id,
        conversationId: m.conversation_id,
        role: m.role,
        content: cleaned.text,
        model: m.model,
        createdAt: m.created_at,
        piiRedacted: cleaned.redacted,
      };
    });
  }
  const errMsg = convRes.error?.message ?? usageRes.error?.message ?? null;
  return {
    ok: !errMsg,
    error: errMsg,
    redacted: redact,
    failedOnly,
    conversations,
    selectedConversationId: selectedId,
    messages,
    usageRecords,
  };
}
