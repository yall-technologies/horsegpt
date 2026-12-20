// Private test gate. With TESTER_MODE=1 only named testers may use the signed-in app; everyone else who signs in
// sees /invite-only. Pure functions (no imports) so the proxy and the unit tests share them.
//
// Stopgap until the database has a tester flag: testers are listed in TESTER_EMAILS (comma list of emails) and
// TESTER_PHONES (comma list of numbers, E.164 like +15125550123). An empty list lets nobody in (fails closed).

const BARE_8 = 8;
export type GateConfig = { on: boolean; emails: Set<string>; phones: Set<string> };
export type GateUser = { email?: string | null; phone?: string | null } | null;
export type GateDecision = "allow" | "page" | "api";

const digits = (v: string) => v.replace(/\D/g, "");

export function gateConfig(env: Record<string, string | undefined>): GateConfig {
  const list = (v: string | undefined) => (v ?? "").split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean);
  return {
    on: env.TESTER_MODE === "1",
    emails: new Set(list(env.TESTER_EMAILS).map((e) => e.toLowerCase())),
    phones: new Set(list(env.TESTER_PHONES).map(digits).filter((d) => d.length >= BARE_8)),
  };
}

export function isTester(cfg: GateConfig, user: GateUser): boolean {
  if (!user) return false;
  const email = (user.email ?? "").trim().toLowerCase();
  const phone = digits(user.phone ?? "");
  return (email !== "" && cfg.emails.has(email)) || (phone.length >= BARE_8 && cfg.phones.has(phone));
}

// Paths a signed-in non-tester may still open: the invite-only page itself, sign-in/out, legal and help pages,
// and the Stripe webhook (it carries no sign-in).
const OPEN = [/^\/invite-only$/, /^\/sign-in/, /^\/auth\/callback$/, /^\/offline$/, /^\/help$/, /^\/privacy$/, /^\/legal(\/|$)/,
  /^\/\.well-known\//, /^\/sw\.js$/, /^\/api\/stripe\//];

// What the proxy does for one request. Signed-out visitors are not this gate's business (the sign-in redirect handles them).
export function testerGate(cfg: GateConfig, user: GateUser, path: string): GateDecision {
  if (!cfg.on || !user) return "allow";
  if (OPEN.some((r) => r.test(path))) return "allow";
  if (isTester(cfg, user)) return "allow";
  return path.startsWith("/api/") ? "api" : "page";
}
