// Production hosts that may serve the app. Any other host gets a plain 404 in production
// (see web/proxy.ts). Add a host here when Vercel is given that domain.
export const PROD_HOSTS = new Set([
  "horsegpt.com", "www.horsegpt.com", "admin.horsegpt.com", "horsegpt-web.vercel.app",
  "yalls.ai", "www.yalls.ai",
]);

export const ADMIN_HOST = "admin.horsegpt.com";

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

// Internal studio tree. Public admin-host URLs stay /admin/... and rewrite here.
const LOCAL_STUDIO = /^\/admin\/(starter|roadmap|asks|proof|builder|registry|switches|rules|rulebook|locks|pathways|dlq|fields)(\/|$)/;

export function studioPathForHost(host: string, path: string): string | null {
  // Local click-through has no admin-host rewrite, so studio-only /admin links would 404.
  if (host === "localhost" || host === "127.0.0.1") {
    return LOCAL_STUDIO.test(path) ? `/studio/${path.slice("/admin/".length)}` : null;
  }
  if (host !== ADMIN_HOST) return null;
  if (path === "/" || path === "/admin") return "/studio";
  if (path.startsWith("/admin/")) return `/studio/${path.slice("/admin/".length)}`;
  if (path === "/studio" || path.startsWith("/studio/")) return path;
  return null;
}

// The studio tree is only for the admin host. The member site keeps product admin at /admin.
export function memberHostBlocksStudio(host: string, path: string): boolean {
  // Local click-through runs on localhost, where the admin host cookie rules cannot be used over HTTP.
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
];

export function adminHostAllows(path: string): boolean {
  return ADMIN_HOST_OPEN.some((r) => r.test(path));
}
