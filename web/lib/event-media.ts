// Event video links, venue map pins and ticket types: pure helpers for the screens and unit tests
// (tests/unit/event-media.test.mjs). Nothing here talks to the network.

// ---------- video ----------

export type VideoProvider = "youtube" | "vimeo" | "other";
export type VideoLink = { provider: VideoProvider; embedUrl: string | null; watchUrl: string; label: string };

const YT_ID = /^[A-Za-z0-9_-]{11}$/;

/** A stream or replay link -> where to embed it (YouTube, Vimeo) or just link out (any other provider's page). */
export function videoLink(input: string): VideoLink | null {
  let u: URL;
  try { u = new URL(input.trim()); } catch { return null; }
  if (u.protocol !== "https:") return null;
  const host = u.hostname.replace(/^www\.|^m\./, "");
  const watchUrl = u.toString();
  if (host === "youtube.com" || host === "youtu.be" || host === "youtube-nocookie.com") {
    let id: string | null = null;
    if (host === "youtu.be") id = u.pathname.slice(1).split("/")[0] ?? null;
    else if (u.pathname === "/watch") id = u.searchParams.get("v");
    else {
      const m = /^\/(?:live|embed|shorts|v)\/([^/?]+)/.exec(u.pathname);
      if (m) id = m[1] ?? null;
    }
    if (id && YT_ID.test(id)) return { provider: "youtube", embedUrl: `https://www.youtube-nocookie.com/embed/${id}`, watchUrl, label: "YouTube" };
    return { provider: "youtube", embedUrl: null, watchUrl, label: "YouTube" }; // a channel's /live page etc.: link out
  }
  if (host === "vimeo.com" || host === "player.vimeo.com") {
    const m = /\/(?:video\/|event\/)?(\d{5,12})(?:\/|$)/.exec(u.pathname);
    const isEvent = u.pathname.includes("/event/");
    if (m) return { provider: "vimeo", embedUrl: isEvent ? `https://vimeo.com/event/${m[1]}/embed` : `https://player.vimeo.com/video/${m[1]}`, watchUrl, label: "Vimeo" };
    return { provider: "vimeo", embedUrl: null, watchUrl, label: "Vimeo" };
  }
  return { provider: "other", embedUrl: null, watchUrl, label: host };
}

export type StreamTiming = { kind: "live" | "replay"; isLive: boolean; startsAt: string | null; endsAt: string | null };

/** Live now: the producer switched it on, or now is inside its posted window. Replays are never "live". */
export function isLiveNow(s: StreamTiming, now: Date): boolean {
  if (s.kind !== "live") return false;
  if (s.isLive) return true;
  if (!s.startsAt) return false;
  const t = now.getTime();
  const start = Date.parse(s.startsAt);
  const end = s.endsAt ? Date.parse(s.endsAt) : start + 4 * 3_600_000; // no end posted: treat as 4 hours
  return t >= start - 5 * 60_000 && t < end;
}

export function streamStatus(s: StreamTiming, now: Date): "live" | "soon" | "later" | "ended" | "replay" {
  if (s.kind === "replay") return "replay";
  if (isLiveNow(s, now)) return "live";
  if (!s.startsAt) return "later";
  const start = Date.parse(s.startsAt);
  if (start > now.getTime()) return start - now.getTime() < 24 * 3_600_000 ? "soon" : "later";
  return "ended";
}

// ---------- venue map ----------

export const PIN_KINDS = [
  { key: "ring", label: "Ring or arena", short: "Ring" },
  { key: "warmup", label: "Warm-up pen", short: "Warm-up" },
  { key: "stalls", label: "Stalls", short: "Stalls" },
  { key: "parking", label: "Parking", short: "Parking" },
  { key: "trailer", label: "Trailer and RV parking", short: "Trailers" },
  { key: "food", label: "Food", short: "Food" },
  { key: "restrooms", label: "Restrooms", short: "Restrooms" },
  { key: "first_aid", label: "First aid", short: "First aid" },
  { key: "office", label: "Show office", short: "Office" },
  { key: "entrance", label: "Entrance or tickets", short: "Entrance" },
  { key: "seating", label: "Seating", short: "Seating" },
  { key: "other", label: "Something else", short: "Other" },
] as const;
export type PinKind = (typeof PIN_KINDS)[number]["key"];
export const isPinKind = (k: string): k is PinKind => PIN_KINDS.some((p) => p.key === k);
export const pinLabel = (k: string) => PIN_KINDS.find((p) => p.key === k)?.label ?? "Spot";

/** A tap on the map image (pixels inside the image box) -> percent position, clamped and rounded to 0.1. */
export function pinFromTap(x: number, y: number, width: number, height: number): { x: number; y: number } | null {
  if (!(width > 0 && height > 0)) return null;
  const c = (v: number) => Math.round(Math.min(100, Math.max(0, v)) * 10) / 10;
  return { x: c((x / width) * 100), y: c((y / height) * 100) };
}

// ---------- tickets ----------

export type TicketSale = "link" | "stripe" | "gate" | "free";
export type TicketInput = { name: string; priceCents: number | null; sale: TicketSale; buyUrl: string | null };

export function ticketProblems(t: TicketInput): string[] {
  const out: string[] = [];
  if (t.name.trim().length < 2) out.push("Name the ticket, for example: Adult day pass.");
  if (t.sale !== "free" && (t.priceCents == null || t.priceCents < 0)) out.push("Type the price, or pick Free.");
  if (t.sale === "stripe" && (t.priceCents ?? 0) < 50) out.push("Card payments need a price of at least 50 cents.");
  if ((t.priceCents ?? 0) > 1_000_000) out.push("Ticket prices top out at $10,000.");
  if (t.sale === "link") {
    if (!t.buyUrl) out.push("Paste the link to your ticket seller.");
    else if (!/^https:\/\/[^\s]+\.[^\s]+$/.test(t.buyUrl)) out.push("The ticket link must start with https://");
  }
  return out;
}

/** Stripe only in test mode: the key must be a test key. Never reads or shows the value. */
export const stripeTestReady = (key: string | undefined) => Boolean(key && key.startsWith("sk_test_"));

export const SALE_LABEL: Record<TicketSale, string> = {
  link: "Buy from the producer's ticket seller",
  stripe: "Pay by card here (test mode)",
  gate: "Pay at the gate",
  free: "Free",
};
