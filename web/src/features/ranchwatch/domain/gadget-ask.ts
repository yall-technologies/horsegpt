import { STATE } from "../config/limits.ts";

const KEY = /^Bearer (ranch_[A-Za-z0-9_-]{43})$/, BODY_MOST = 1000, NO_KEY = 401, BAD = 400;
type Refused = { refused: "no_key" | "bad_reading"; status: number };
type Asked = { key: string; value: number | null; state: string | null };
const refuse = (refused: Refused["refused"], status: number): Refused => ({ refused, status });

/** Reads what a gadget sent. The key's shape is checked first, then the size it claims, so a long body is turned away before it is read. */
export async function gadgetAsk(req: Request): Promise<Refused | Asked> {
  const key = KEY.exec(req.headers.get("authorization") ?? "")?.[1];
  if (!key) return refuse("no_key", NO_KEY);
  if (Number(req.headers.get("content-length") ?? 0) > BODY_MOST) return refuse("bad_reading", BAD);
  const raw = await req.text();
  if (raw.length > BODY_MOST) return refuse("bad_reading", BAD);
  let body: { value?: unknown; state?: unknown } | null = null;
  try { body = JSON.parse(raw); } catch { /* answered below */ }
  const value = typeof body?.value === "number" && Number.isFinite(body.value) ? body.value : null;
  const state = typeof body?.state === "string" && Object.hasOwn(STATE, body.state) ? body.state : null;
  return value === null && state === null ? refuse("bad_reading", BAD) : { key, value, state };
}
