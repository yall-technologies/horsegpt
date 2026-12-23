"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { cx } from "@core/ui/cx";
import type { AdminAiChatsPayload } from "../server/read-ai-chats";

const COST_DECIMALS = 4;
const ERROR_TABLE_PREVIEW = 12;

export function AiChatsClient() {
  const [payload, setPayload] = useState<AdminAiChatsPayload | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selectedIdRef = useRef<string | null>(null);
  const [failedOnly, setFailedOnly] = useState(false);
  const [redact, setRedact] = useState(true);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async (convId: string | null, onlyFailed: boolean, piiRedact: boolean) => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (convId) params.set("conversationId", convId);
      if (onlyFailed) params.set("failedOnly", "1");
      params.set("redact", piiRedact ? "1" : "0");
      const res = await fetch(`/api/studio/ai-chats?${params.toString()}`, { cache: "no-store" });
      if (!res.ok) {
        setErr(`Unable to load AI chats (${res.status})`);
        setLoading(false);
        return;
      }
      const next = (await res.json()) as AdminAiChatsPayload;
      setPayload(next);
      selectedIdRef.current = next.selectedConversationId;
      setSelectedId(next.selectedConversationId);
      setErr(next.error);
    } catch {
      setErr("Network error loading AI chats.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(selectedIdRef.current, failedOnly, redact);
  }, [failedOnly, redact, load]);

  function openConversation(id: string) {
    selectedIdRef.current = id;
    setSelectedId(id);
    void load(id, failedOnly, redact);
  }

  const needle = search.trim().toLowerCase();
  const visibleConvs = (payload?.conversations ?? []).filter((c) => {
    if (!needle) return true;
    return c.title.toLowerCase().includes(needle) || c.id.toLowerCase().includes(needle);
  });

  const selectedUsage = (payload?.usageRecords ?? []).filter((u) => u.conversationId === selectedId);
  const recentUsage = (payload?.usageRecords ?? []).slice(0, ERROR_TABLE_PREVIEW);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 rounded-[16px] border border-line bg-card p-3">
        <input
          type="search"
          value={search}
          onChange={(ev) => setSearch(ev.target.value)}
          placeholder="Filter chats by title or conversation ID..."
          className="min-h-12 min-w-[200px] flex-1 rounded-[10px] border border-line bg-transparent px-3 text-[14px] text-ink"
        />
        <button
          type="button"
          onClick={() => setFailedOnly((prev) => !prev)}
          className={cx(
            "inline-flex min-h-12 items-center rounded-[10px] border px-3 text-[13px] font-semibold",
            failedOnly ? "border-ink bg-ink text-card" : "border-line text-ink",
          )}
        >
          {failedOnly ? "Failed / 503 Only: ON" : "Failed / 503 Only: OFF"}
        </button>
        <button
          type="button"
          onClick={() => setRedact((prev) => !prev)}
          className={cx(
            "inline-flex min-h-12 items-center rounded-[10px] border px-3 text-[13px] font-semibold",
            redact ? "border-ink bg-ink text-card" : "border-line text-ink",
          )}
        >
          {redact ? "PII Redaction: ON" : "PII Redaction: RAW"}
        </button>
        <button
          type="button"
          onClick={() => void load(selectedId, failedOnly, redact)}
          className="inline-flex min-h-12 items-center rounded-[10px] border border-line px-3 text-[13px] font-semibold text-ink"
        >
          Refresh
        </button>
      </div>

      {err ? <p className="error-box">{err}</p> : null}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <section aria-label="Recent AI conversations" className="rounded-[16px] border border-line bg-card p-3 lg:col-span-5">
          <h2 className="mb-2 text-[14px] font-semibold text-ink">
            Conversations ({visibleConvs.length})
          </h2>
          {loading && !payload ? (
            <p className="py-4 text-[14px] text-muted">Loading conversations...</p>
          ) : visibleConvs.length === 0 ? (
            <p className="py-4 text-[14px] text-muted">No matching conversations found.</p>
          ) : (
            <ul className="max-h-[480px] space-y-1.5 overflow-y-auto">
              {visibleConvs.map((conv) => {
                const isSelected = conv.id === selectedId;
                return (
                  <li key={conv.id}>
                    <button
                      type="button"
                      onClick={() => openConversation(conv.id)}
                      className={cx(
                        "w-full rounded-[12px] border p-3 text-left",
                        isSelected ? "border-ink bg-line/40" : "border-line hover:bg-line/20",
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-[14px] font-semibold text-ink">{conv.title}</span>
                        {conv.failedCalls > 0 ? (
                          <span className="shrink-0 rounded bg-red-600 px-1.5 py-0.5 text-[11px] font-semibold text-white">
                            {conv.failedCalls} err
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-1 text-[12px] text-muted">
                        {new Date(conv.updatedAt).toLocaleString()} · {conv.totalCalls} calls
                        {conv.lastModel ? ` · ${conv.lastModel}` : ""}
                      </p>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section aria-label="Full chat transcript" className="rounded-[16px] border border-line bg-card p-4 lg:col-span-7">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2">
            <h2 className="text-[15px] font-semibold text-ink">Full Transcript</h2>
            {selectedId ? <span className="font-mono text-[12px] text-muted">{selectedId}</span> : null}
          </div>
          {selectedUsage.length > 0 ? (
            <div className="mb-3 flex flex-wrap gap-2">
              {selectedUsage.map((u) => (
                <span key={u.id} className="rounded-full border border-line px-2.5 py-1 text-[12px] text-ink">
                  {u.outcome.toUpperCase()} · {u.model} · {u.ms}ms · ${u.costUsd.toFixed(COST_DECIMALS)}
                </span>
              ))}
            </div>
          ) : null}
          {!selectedId ? (
            <p className="py-6 text-[14px] text-muted">Select a conversation on the left to inspect every message.</p>
          ) : (payload?.messages.length ?? 0) === 0 ? (
            <p className="py-6 text-[14px] text-muted">No messages stored for this conversation.</p>
          ) : (
            <ol className="max-h-[520px] space-y-3 overflow-y-auto">
              {(payload?.messages ?? []).map((msg) => (
                <li
                  key={msg.id}
                  className={cx(
                    "rounded-[12px] border p-3",
                    msg.role === "user" ? "border-line bg-line/20" : "border-line bg-card",
                  )}
                >
                  <div className="mb-1 flex items-center justify-between gap-2 text-[12px] text-muted">
                    <span className="font-semibold uppercase text-ink">
                      {msg.role}
                      {msg.model ? ` · ${msg.model}` : ""}
                    </span>
                    <span>
                      {msg.piiRedacted ? "PII scrubbed · " : ""}
                      {new Date(msg.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <p className="whitespace-pre-wrap text-[14px] leading-relaxed text-ink">{msg.content}</p>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      <section aria-label="Recent AI usage and errors" className="rounded-[16px] border border-line bg-card p-4">
        <h2 className="mb-2 text-[14px] font-semibold text-ink">Recent AI Usage &amp; Latency Log</h2>
        {recentUsage.length === 0 ? (
          <p className="text-[14px] text-muted">No recent AI usage records.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead>
                <tr className="border-b border-line text-muted">
                  <th className="py-2 pr-3">Time</th>
                  <th className="py-2 pr-3">Outcome</th>
                  <th className="py-2 pr-3">Model</th>
                  <th className="py-2 pr-3">Job</th>
                  <th className="py-2 pr-3">Latency</th>
                  <th className="py-2 pr-3">Cost</th>
                  <th className="py-2">Thread</th>
                </tr>
              </thead>
              <tbody>
                {recentUsage.map((row) => (
                  <tr key={row.id} className="border-b border-line/50">
                    <td className="py-2 pr-3 text-muted">{new Date(row.createdAt).toLocaleTimeString()}</td>
                    <td className="py-2 pr-3 font-semibold text-ink">{row.outcome}</td>
                    <td className="py-2 pr-3 text-ink">{row.model}</td>
                    <td className="py-2 pr-3 text-muted">{row.job}</td>
                    <td className="py-2 pr-3 text-ink">{row.ms}ms</td>
                    <td className="py-2 pr-3 text-ink">${row.costUsd.toFixed(COST_DECIMALS)}</td>
                    <td className="py-2">
                      {row.conversationId ? (
                        <button
                          type="button"
                          onClick={() => openConversation(row.conversationId as string)}
                          className="font-semibold text-ink underline"
                        >
                          Inspect
                        </button>
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
