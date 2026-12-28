// Production hosts that may serve the app. Any other host gets a plain 404 in production
// (see web/proxy.ts). Add a host here when Vercel is given that domain.
export const PROD_HOSTS = new Set([
  "horsegpt.com", "www.horsegpt.com", "admin.horsegpt.com", "horsegpt-web.vercel.app",
  "yalls.ai", "www.yalls.ai",
]);

export const ADMIN_HOST = "admin.horsegpt.com";

export const MEMBER_HOSTS = new Set(["horsegpt.com", "www.horsegpt.com"]);

// All 19 product-admin operational paths that previously ping-ponged off admin.horsegpt.com.
// Every one of these now stays natively on admin.horsegpt.com with zero host bounce.
export const PRODUCT_ADMIN_PATHS = [
  "members",
  "invites",
  "reports",
  "claims",
  "same-names",
  "support",
  "support-replies",
  "data-requests",
  "business",
  "directory",
  "wiki",
  "sport-results",
  "visibility",
  "knowledge",
  "answer-test",
  "ai",
  "ai-accounts",
  "plans",
  "phone-countries",
] as const;

// Four duplicate routes consolidated onto the canonical (studio) tree on admin.horsegpt.com.
export const CONSOLIDATED_STUDIO_PATHS = new Set(["audit", "ingestion", "knowledge", "settings"]);

// Product-admin paths served directly by web/app/(app)/admin/* on admin.horsegpt.com (no /studio rewrite).
// Live Numbers and Yalls Cash have no studio twin: their pages are only in the app tree.
const LIVE_NUMBERS = "command-center";
const CASH = "cash";
// Health lists: one page in the app tree, no studio twin.
const HEALTH_LISTS = "health-lists";
const NATIVE_ADMIN_APP_PATHS = new Set<string>([
  ...PRODUCT_ADMIN_PATHS.filter((segment) => !CONSOLIDATED_STUDIO_PATHS.has(segment)),
  LIVE_NUMBERS,
  HEALTH_LISTS,
  CASH,
]);

const PRODUCT_ADMIN_SET = new Set<string>(PRODUCT_ADMIN_PATHS);

// Studio-only paths rewritten on localhost where admin-host subdomain routing is inactive.
const LOCAL_STUDIO = new Set([
  "starter", "roadmap", "asks", "proof", "builder", "registry", "switches", "rules", "rulebook",
  "locks", "pathways", "dlq", "fields", "specialists", "tools", "controls", "evening", "editor",
  "match", "moderation", "open-ag", "proactive", "slo", "view-as", "ai-chats",
  "suggestions", "help", "staff", "legal", "second-looks", "words", "alerts", "sources", "support-sorting", "apps",
]);

function adminSegment(path: string): string | null {
  if (!path.startsWith("/admin/")) return null;
  const rest = path.slice("/admin/".length);
  const slash = rest.indexOf("/");
  return slash === -1 ? rest : rest.slice(0, slash);
}

export function isProductAdminPath(path: string): boolean {
  const seg = adminSegment(path);
  return seg !== null && PRODUCT_ADMIN_SET.has(seg);
}

export function verticalPackForHost(host: string): "equine" | "multi" {
  return host === "yalls.ai" || host === "www.yalls.ai" ? "multi" : "equine";
}

// After sign-in: Admin Studio on the admin host, the member chat on every other host.
export function homeForHost(host: string): string {
  return host === ADMIN_HOST ? "/admin" : "/chat";
}

// admin.horsegpt.com/ is the admin home. Other paths stay as they are so sign-in and /admin/... still work.
export function pathForHost(host: string, path: string): string {
  return host === ADMIN_HOST && path === "/" ? "/admin" : path;
}

// Rewrites studio routes on admin.horsegpt.com onto the internal /studio tree while keeping
// native (app)/admin/* routes served directly on admin.horsegpt.com (zero host ping-pong).
export function studioPathForHost(host: string, path: string): string | null {
  const seg = adminSegment(path);
  if (host === "localhost" || host === "127.0.0.1") {
    return seg !== null && LOCAL_STUDIO.has(seg) ? `/studio/${path.slice("/admin/".length)}` : null;
  }
  if (host !== ADMIN_HOST) return null;
  if (path === "/" || path === "/admin") return "/studio";
  if (path.startsWith("/admin/")) {
    if (seg !== null && NATIVE_ADMIN_APP_PATHS.has(seg)) return null;
    return `/studio/${path.slice("/admin/".length)}`;
  }
  if (path === "/studio" || path.startsWith("/studio/")) return path;
  return null;
}

// When configured (production or ADMIN_HOST_REDIRECT=1), send /admin/* visits on horsegpt.com
// cleanly to https://admin.horsegpt.com so all admin work lives on one host.
export function adminHostRedirectForMemberHost(host: string, path: string, enabled: boolean): string | null {
  if (!enabled || !MEMBER_HOSTS.has(host)) return null;
  if (path === "/admin" || path.startsWith("/admin/")) {
    return `https://${ADMIN_HOST}${path}`;
  }
  return null;
}

// The studio tree is only for the admin host.
export function memberHostBlocksStudio(host: string, path: string): boolean {
  if (host === "localhost" || host === "127.0.0.1") return false;
  return host !== ADMIN_HOST && (path === "/studio" || path.startsWith("/studio/"));
}

// Auth, legal, Admin Studio, and studio/health API endpoints stay on the admin host.
// Member pages and member /api/* routes are blocked on admin.horsegpt.com.
const ADMIN_HOST_OPEN = [
  /^\/$/,
  /^\/admin(\/|$)/,
  /^\/studio(\/|$)/,
  /^\/sign-in(\/|$)/,
  /^\/forgot-password$/,
  /^\/reset-password$/,
  /^\/auth\/callback$/,
  /^\/invite-only$/,
  /^\/reactivate$/,
  /^\/offline$/,
  /^\/help(\/|$)/,
  /^\/privacy$/,
  /^\/terms$/,
  /^\/legal(\/|$)/,
  /^\/api\/health(\/|$)/,
  /^\/api\/studio(\/|$)/,
  // The button on /admin/cash that undoes a sale. Its route checks for staff itself.
  /^\/wallet\/reverse$/,
  new RegExp(`^/api/admin/(${LIVE_NUMBERS}|history)$`),
];

export function adminHostAllows(path: string): boolean {
  return ADMIN_HOST_OPEN.some((r) => r.test(path));
}
