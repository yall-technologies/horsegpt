// The browser's allow list for a page (Content-Security-Policy). A script runs only when it carries this page
// load's one-time code, so text a member typed can never run as code. Kept in code: it is a safety rule.
// No report address: a browser's report names the full page address, which can hold an invite code.

// Built ahead of time and shared by everyone, so no one-time code can be put in them. They show no member data.
const PREBUILT = new Set(["/help", "/legal", "/offline"]);

const ROBOT_CHECK = "https://challenges.cloudflare.com";
const VIDEO_PLAYERS = ["https://www.youtube-nocookie.com", "https://player.vimeo.com", "https://vimeo.com"];
const STRIPE_PAGES = ["https://checkout.stripe.com", "https://billing.stripe.com", "https://connect.stripe.com"];

type Page = { path: string; code: string; supabaseUrl?: string; development?: boolean };

function supabaseOrigins(url?: string): string[] {
  if (!url || !URL.canParse(url)) return [];
  const { origin } = new URL(url);
  return [origin, origin.replace(/^http/, "ws")];
}

export function contentPolicy({ path, code, supabaseUrl, development = false }: Page): string {
  const supabase = supabaseOrigins(supabaseUrl);
  const scripts = PREBUILT.has(path) ? ["'unsafe-inline'"] : [`'nonce-${code}'`, "'strict-dynamic'"];
  const rules: Record<string, string[]> = {
    "default-src": ["'self'"],
    // wasm: the ride video reader. React's own tools need eval while developing, never on the live site.
    "script-src": ["'self'", ...scripts, "'wasm-unsafe-eval'", ROBOT_CHECK, ...(development ? ["'unsafe-eval'"] : [])],
    "script-src-attr": ["'none'"],
    "style-src": ["'self'", "'unsafe-inline'"], // sizes and colors set on single elements
    // Members add their own barn cameras and we list podcasts, so pictures, sound and streams can sit on any https site.
    "img-src": ["'self'", "data:", "blob:", "https:", ...supabase],
    "media-src": ["'self'", "data:", "blob:", "https:", ...supabase],
    "connect-src": ["'self'", "data:", "blob:", "https:", ...supabase],
    "font-src": ["'self'", "data:"],
    "worker-src": ["'self'", "blob:"], // the map and the video stream reader
    "frame-src": [...VIDEO_PLAYERS, ROBOT_CHECK],
    "form-action": ["'self'", ...STRIPE_PAGES, ...supabase],
    "frame-ancestors": ["'none'"],
    "base-uri": ["'self'"],
    "object-src": ["'none'"],
  };
  return Object.entries(rules).map(([name, allowed]) => `${name} ${allowed.join(" ")}`).join("; ");
}
