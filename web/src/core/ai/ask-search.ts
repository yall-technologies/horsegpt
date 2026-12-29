// One question to Ollama's web search with one account. "Too many at once" (429) gets one more try after the wait the
// service asks for, or a second; any other refusal goes back to the caller, which tries the next account.
type Row = { title?: string; url: string; content?: string };
export type SearchReply = { ok: true; rows: Row[] } | { ok: false; error: string };

const URL_SEARCH = "https://ollama.com/api/web_search";
const TOO_MANY = 429, NO_CREDITS = 402, REFUSED = 401;
const WAIT_MS = 1000, LONGEST_WAIT_MS = 3000, WHY_CHARS = 120;
// The words key-check.ts knows, so an account that can't pay or was refused rests and a busy one doesn't.
const WHY: Readonly<Record<number, string>> = { [NO_CREDITS]: "payment required", [REFUSED]: "unauthorized", [TOO_MANY]: "too many searches" };

const waitFor = (res: Response) => {
  const asked = Number(res.headers.get("retry-after")) * WAIT_MS;
  return asked > 0 ? asked : WAIT_MS;
};

export async function askSearch(apiKey: string, body: { query: string; max_results: number }, searchMs: number, ask: typeof fetch = fetch): Promise<SearchReply> {
  const once = () => ask(URL_SEARCH, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(searchMs),
  });
  try {
    let res = await once();
    if (res.status === TOO_MANY && waitFor(res) <= LONGEST_WAIT_MS) {
      const ms = waitFor(res);
      await new Promise((r) => setTimeout(r, ms));
      res = await once();
    }
    if (res.ok) return { ok: true, rows: ((await res.json())?.results ?? []) as Row[] };
    const said = (await res.text().catch(() => "")).replace(/\s+/g, " ").slice(0, WHY_CHARS);
    if (res.status === TOO_MANY) console.warn("web search limit", said); // only here: the words of a limit must not rest the account for chat
    return { ok: false, error: `HTTP ${res.status} ${WHY[res.status] ?? said}`.trim() };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
}
