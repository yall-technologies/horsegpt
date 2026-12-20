// Production hosts that may serve the app. Any other host gets a plain 404 in production
// (see web/proxy.ts). Add a host here when Vercel is given that domain.
export const PROD_HOSTS = new Set(["horsegpt.com", "www.horsegpt.com", "admin.horsegpt.com", "horsegpt-web.vercel.app"]);

export const ADMIN_HOST = "admin.horsegpt.com";

// After sign-in: Admin Studio on the admin host, the member chat on every other host.
export function homeForHost(host: string): string {
  return host === ADMIN_HOST ? "/admin" : "/chat";
}

// admin.horsegpt.com/ is the admin home. Other paths stay as they are so sign-in and /admin/... still work.
export function pathForHost(host: string, path: string): string {
  return host === ADMIN_HOST && path === "/" ? "/admin" : path;
}

// Auth, legal, and Admin Studio stay on the admin host. Member app paths do not.
const ADMIN_HOST_OPEN = [
  /^\/$/,
  /^\/admin(\/|$)/,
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
  /^\/api\//,
];

export function adminHostAllows(path: string): boolean {
  return ADMIN_HOST_OPEN.some((r) => r.test(path));
}
