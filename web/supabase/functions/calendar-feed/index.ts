// HorseGPT calendar subscription feed (BARN-11): Google / Apple Calendar fetch
//   https://<project>.supabase.co/functions/v1/calendar-feed?token=<secret token>
// and get an iCalendar (.ics) file of the feed owner's HorseGPT dates (30 days back, 365 days ahead).
// The token is made in the app by horsegpt.calendar_feed_create(); only its hash is stored. The database function
// horsegpt.calendar_feed_events(token) applies the owner's own access rules and can only be called with the
// service role, which this function reads from the environment (never from code).
// Deploy with JWT checks off (calendar apps cannot sign in): supabase functions deploy calendar-feed --no-verify-jwt

// Give up on a service that has not answered by then, so this function never hangs.
const ANSWER_WAIT_MS = 10_000;

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

type FeedRow = {
  uid: string;
  title: string;
  description: string;
  starts_at: string;
  ends_at: string;
  all_day: boolean;
  area_name: string;
  status: string;
};

function esc(s: string): string {
  return (s ?? "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

// iCalendar lines are folded at 75 octets.
function fold(line: string): string {
  const bytes = new TextEncoder().encode(line);
  if (bytes.length <= 75) return line;
  const out: string[] = [];
  let cur = "";
  for (const ch of line) {
    if (new TextEncoder().encode(cur + ch).length > (out.length ? 74 : 75)) {
      out.push(cur);
      cur = ch;
    } else cur += ch;
  }
  out.push(cur);
  return out.join("\r\n ");
}

function stamp(iso: string): string {
  return new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}
function day(iso: string): string {
  return new Date(iso).toISOString().slice(0, 10).replace(/-/g, "");
}

function toIcs(rows: FeedRow[]): string {
  const now = stamp(new Date().toISOString());
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//HorseGPT//Barn calendar//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:HorseGPT",
  ];
  for (const r of rows) {
    lines.push("BEGIN:VEVENT", `UID:${r.uid}@horsegpt`, `DTSTAMP:${now}`);
    if (r.all_day) {
      const end = new Date(new Date(r.starts_at).getTime() + 86400000).toISOString();
      lines.push(`DTSTART;VALUE=DATE:${day(r.starts_at)}`, `DTEND;VALUE=DATE:${day(end)}`);
    } else {
      lines.push(`DTSTART:${stamp(r.starts_at)}`, `DTEND:${stamp(r.ends_at)}`);
    }
    lines.push(
      `SUMMARY:${esc(r.title)}`,
      `CATEGORIES:${esc(r.area_name)}`,
      `DESCRIPTION:${esc([r.area_name, r.description].filter(Boolean).join(" - "))}`,
      `STATUS:${r.status === "open" ? "CONFIRMED" : r.status === "skipped" ? "CANCELLED" : "CONFIRMED"}`,
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}

Deno.serve(async (req: Request) => {
  if (req.method !== "GET" && req.method !== "HEAD") return new Response("Method not allowed", { status: 405 });
  if (!SUPABASE_URL || !SERVICE_KEY) return new Response("Not configured", { status: 500 });
  const token = new URL(req.url).searchParams.get("token") ?? "";
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return new Response("Not found", { status: 404 });

  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/calendar_feed_events`, {
    method: "POST",
    headers: {
      apikey: SERVICE_KEY,
      Authorization: `Bearer ${SERVICE_KEY}`,
      "Content-Type": "application/json",
      "Content-Profile": "horsegpt",
      "Accept-Profile": "horsegpt",
    },
    body: JSON.stringify({ p_token: token }),
    signal: AbortSignal.timeout(ANSWER_WAIT_MS),
  }).catch(() => null);
  if (!res?.ok) return new Response("Calendar unavailable", { status: 502 });
  const rows = (await res.json()) as FeedRow[];
  if (!Array.isArray(rows) || rows.length === 0) {
    // Same answer for a wrong, turned-off or empty feed, so tokens cannot be probed.
    return new Response(toIcs([]), { headers: { "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "private, max-age=900" } });
  }
  return new Response(req.method === "HEAD" ? null : toIcs(rows), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="horsegpt.ics"',
      "Cache-Control": "private, max-age=900",
    },
  });
});
