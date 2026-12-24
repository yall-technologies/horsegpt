/** How a text ended, from either of Twilio's two report shapes. Phone numbers in the report are never read. */
export type TextOutcome = { ref: string; outcome: "sending" | "delivered" | "failed"; error: number | null };

const OUTCOME: Record<string, TextOutcome["outcome"]> = {
  accepted: "sending", scheduled: "sending", queued: "sending", sending: "sending", sent: "sending",
  delivered: "delivered", read: "delivered", undelivered: "failed", failed: "failed",
};

const one = (ref: unknown, status: unknown, error: unknown): TextOutcome[] => {
  const outcome = OUTCOME[String(status ?? "").toLowerCase()];
  const code = Number(error);
  if (typeof ref !== "string" || !/^[A-Za-z0-9]{10,64}$/.test(ref) || !outcome) return [];
  return [{ ref, outcome, error: outcome === "failed" && Number.isInteger(code) && code > 0 ? code : null }];
};

type StreamEvent = { data?: Record<string, unknown> };

/** Messaging sends a form per text; Verify sends a JSON list of events. Anything else gives an empty list. */
export function readTextOutcomes(body: string, json: boolean): TextOutcome[] {
  if (!json) {
    const f = new URLSearchParams(body);
    return one(f.get("MessageSid"), f.get("MessageStatus"), f.get("ErrorCode"));
  }
  let events: unknown;
  try { events = JSON.parse(body); } catch { return []; }
  return (Array.isArray(events) ? events as StreamEvent[] : [])
    .flatMap((e) => one(e?.data?.attempt_sid ?? e?.data?.messageSid, e?.data?.message_status ?? e?.data?.messageStatus, e?.data?.error_code ?? e?.data?.errorCode));
}

const REASON: Record<number, string> = {
  21610: "The person replied STOP",
  30003: "The phone was off or out of reach",
  30004: "The phone company blocked it for this person",
  30005: "The number doesn't exist",
  30006: "A landline, or a carrier that can't take texts",
  30007: "The carrier filtered it as spam",
  30008: "The carrier gave no reason",
  30034: "Our number isn't registered with the carriers",
};
export const textFailReason = (code: number | null) => (code && REASON[code]) || (code ? "Another reason" : "No reason given");
