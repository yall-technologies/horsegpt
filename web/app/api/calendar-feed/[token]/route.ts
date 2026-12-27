import { supabaseService } from "@core/supabase/service";

// A member's private calendar link (iCalendar, RFC 5545: https://www.rfc-editor.org/rfc/rfc5545) for
// Google Calendar, Apple Calendar and Outlook "subscribe by URL". The token in the address is the only key:
// horsegpt.calendar_feed_events and calendar_feed_shows check its fingerprint, that it isn't turned off, and what that member may see.
// Those functions are granted to service_role only, so this route needs SUPABASE_SECRET_KEY on the server.
export const dynamic = "force-dynamic";

type Ev = { uid: string; title: string; description: string; starts_at: string; ends_at: string | null; all_day: boolean; area_name: string | null; status: string };

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const stamp = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const day = (iso: string) => new Date(iso).toISOString().slice(0, 10).replace(/-/g, "");
const nextDay = (iso: string) => { const d = new Date(iso); d.setUTCDate(d.getUTCDate() + 1); return day(d.toISOString()); };

// Lines longer than 75 octets are folded (RFC 5545 3.1).
function fold(line: string) {
  const out: string[] = [];
  let rest = line;
  while (Buffer.byteLength(rest) > 75) {
    let n = 74;
    while (Buffer.byteLength(rest.slice(0, n)) > 74) n--;
    out.push(rest.slice(0, n));
    rest = " " + rest.slice(n);
  }
  out.push(rest);
  return out.join("\r\n");
}

export async function GET(_: Request, { params }: { params: Promise<{ token: string }> }) {
  const token = (await params).token.replace(/\.ics$/i, "");
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return new Response("Not found", { status: 404 });
  const sb = supabaseService();
  if (!sb) return new Response("Calendar links are not switched on here yet.", { status: 503 });
  const { data, error } = await sb.rpc("calendar_feed_events", { p_token: token });
  if (error) {
    console.error("[calendar feed]", error.message);
    return new Response("Try again later.", { status: 503 });
  }
  // The member's shows are extra: the calendar still loads without them.
  const shows = await sb.rpc("calendar_feed_shows", { p_token: token });
  if (shows.error) console.error("[calendar feed shows]", shows.error.message);
  const now = stamp(new Date().toISOString());
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//HorseGPT//Calendar//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "X-WR-CALNAME:HorseGPT", "REFRESH-INTERVAL;VALUE=DURATION:PT6H", "X-PUBLISHED-TTL:PT6H"];
  for (const e of [...((data ?? []) as Ev[]), ...((shows.data ?? []) as Ev[])]) {
    if (e.status === "skipped") continue;
    lines.push("BEGIN:VEVENT", `UID:${e.uid}@horsegpt.com`, `DTSTAMP:${now}`);
    if (e.all_day) {
      lines.push(`DTSTART;VALUE=DATE:${day(e.starts_at)}`, `DTEND;VALUE=DATE:${e.ends_at && day(e.ends_at) > day(e.starts_at) ? nextDay(e.ends_at) : nextDay(e.starts_at)}`);
    } else {
      lines.push(`DTSTART:${stamp(e.starts_at)}`);
      if (e.ends_at && e.ends_at > e.starts_at) lines.push(`DTEND:${stamp(e.ends_at)}`);
    }
    lines.push(`SUMMARY:${esc((e.status === "done" ? "Done: " : "") + e.title)}`);
    if (e.description) lines.push(`DESCRIPTION:${esc(e.description)}`);
    if (e.area_name) lines.push(`CATEGORIES:${esc(e.area_name)}`);
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return new Response(lines.map(fold).join("\r\n") + "\r\n", {
    headers: { "content-type": "text/calendar; charset=utf-8", "cache-control": "private, max-age=300", "x-robots-tag": "noindex" },
  });
}
