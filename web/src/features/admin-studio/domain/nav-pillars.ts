export type FounderNavItem = {
  href: string;
  label: string;
  keywords: string;
};

export type FounderPillar = {
  id: string;
  title: string;
  items: readonly FounderNavItem[];
};

// The admin menu, in six groups. Surfaces all 8 previously hidden studio screens
// (ingestion, knowledge, match, moderation, open-ag, proactive, slo, view-as), consolidates
// the 4 duplicate routes (audit, ingestion, knowledge, settings), and adds Full AI Chats.
export const FOUNDER_PILLARS: readonly FounderPillar[] = [
  {
    id: "command",
    title: "Overview",
    items: [
      { href: "/admin", label: "Home", keywords: "health overview telemetry mission control" },
      { href: "/admin/command-center", label: "Live Numbers", keywords: "realtime 15s live telemetry mission control" },
      { href: "/admin/alerts", label: "Alerts", keywords: "late waiting broken warnings" },
      { href: "/admin/evening", label: "Evening Report", keywords: "daily report summary" },
      { href: "/admin/slo", label: "Speed & Uptime", keywords: "uptime latency error budget" },
      { href: "/admin/roadmap", label: "Roadmap", keywords: "stories phases plan" },
      { href: "/admin/asks", label: "Asks", keywords: "requests queue triage" },
      { href: "/admin/builder", label: "Builder", keywords: "runs agent queue" },
      { href: "/admin/proof", label: "Proof", keywords: "playbooks verification ci" },
      { href: "/admin/starter", label: "Starter", keywords: "keys setup bootstrap" },
    ],
  },
  {
    id: "ai-chats",
    title: "AI & Chats",
    items: [
      { href: "/admin/ai-chats", label: "AI Chats", keywords: "transcripts messages 503 errors inspector" },
      { href: "/admin/ai", label: "AI & Cost", keywords: "usage tokens spend cap" },
      { href: "/admin/ai-accounts", label: "AI Accounts", keywords: "pool keys providers failover" },
      { href: "/admin/specialists", label: "Specialists", keywords: "router agents prompts" },
      { href: "/admin/proactive", label: "Proactive AI", keywords: "triggers nudges" },
      { href: "/admin/answer-test", label: "Answer Test", keywords: "eval benchmark qa" },
      { href: "/admin/knowledge", label: "Knowledge Sources", keywords: "sources rulebooks rag" },
      { href: "/admin/rulebook", label: "Rulebook", keywords: "associations watch pages" },
      { href: "/admin/tools", label: "AI Tools", keywords: "registry capabilities" },
    ],
  },
  {
    id: "graph-pages",
    title: "Records & Pages",
    items: [
      { href: "/admin/registry", label: "Registry", keywords: "uuid things entities" },
      { href: "/admin/sources", label: "Data Sources", keywords: "pullers feeds stop outside sites" },
      { href: "/admin/ingestion", label: "Imports", keywords: "imports equistat papers feeds" },
      { href: "/admin/match", label: "Match Queue", keywords: "candidates dedupe merge" },
      { href: "/admin/pathways", label: "Pathways", keywords: "graph edges 47 apps" },
      { href: "/admin/fields", label: "Dynamic Fields", keywords: "metafields custom schema" },
      { href: "/admin/open-ag", label: "Open Ag Network", keywords: "api partners public" },
      { href: "/admin/wiki", label: "Wiki Corrections", keywords: "facts edits crowd" },
      { href: "/admin/sport-results", label: "Sport Results", keywords: "shows payouts leaderboards" },
      { href: "/admin/business", label: "Business", keywords: "farms ranches pages" },
      { href: "/admin/directory", label: "Directory", keywords: "listings businesses" },
      { href: "/admin/same-names", label: "Same Names", keywords: "aliases barn registered" },
    ],
  },
  {
    id: "commerce-cash",
    title: "Plans & Members",
    items: [
      { href: "/admin/plans", label: "Plans & Billing", keywords: "stripe subscriptions pricing" },
      { href: "/admin/cash", label: "Yalls Cash", keywords: "wallet payments requests books refund" },
      { href: "/admin/invites", label: "Invites & Affiliates", keywords: "referrals downline codes" },
      { href: "/admin/members", label: "Members", keywords: "users accounts profiles" },
      { href: "/admin/phone-countries", label: "Phone Countries", keywords: "sms otp allowlist 10dlc" },
    ],
  },
  {
    id: "trust-legal",
    title: "Trust & Legal",
    items: [
      { href: "/admin/second-looks", label: "Second Looks", keywords: "appeals hidden put back" },
      { href: "/admin/words", label: "Word List", keywords: "blocked words flag posts" },
      { href: "/admin/legal", label: "Legal Letters", keywords: "takedown copyright court" },
      { href: "/admin/moderation", label: "Moderation", keywords: "safety flags content review" },
      { href: "/admin/reports", label: "Reports", keywords: "abuse complaints" },
      { href: "/admin/claims", label: "Page Claims", keywords: "ownership verification" },
      { href: "/admin/support", label: "Support Inbox", keywords: "tickets helpdesk" },
      { href: "/admin/support-replies", label: "Support Replies", keywords: "macros templates" },
      { href: "/admin/support-sorting", label: "Ticket Sorting", keywords: "rules assign urgent labels" },
      { href: "/admin/suggestions", label: "Suggestions", keywords: "ideas votes board shipped" },
      { href: "/admin/help", label: "Help Articles", keywords: "answers guides faq" },
      { href: "/admin/data-requests", label: "Data Requests", keywords: "gdpr ccpa export delete" },
      { href: "/admin/visibility", label: "Visibility", keywords: "privacy public hidden" },
      { href: "/admin/view-as", label: "Look at an Account", keywords: "view as impersonate preview member" },
    ],
  },
  {
    id: "ops-telemetry",
    title: "Settings & Health",
    items: [
      { href: "/admin/settings", label: "Rules & Settings", keywords: "limits quotas thresholds switches flags toggles prompts editor controls apps" },
      { href: "/admin/apps", label: "Apps", keywords: "store menu rename order pictures pins" },
      { href: "/admin/apps/made", label: "Member-made Apps", keywords: "check approve pause reports shared" },
      { href: "/admin/staff", label: "Staff", keywords: "owner helper access refund limit" },
      { href: "/admin/locks", label: "Locks", keywords: "3-state hooks guard" },
      { href: "/admin/rules", label: "Build Checks", keywords: "rules block warn guardrails" },
      { href: "/admin/dlq", label: "Failed Jobs", keywords: "outbox webhooks retries" },
      { href: "/admin/health-lists", label: "Health Lists", keywords: "vaccines medicine vitals state rules" },
      { href: "/admin/audit", label: "Audit Log", keywords: "history trail actions" },
    ],
  },
] as const;

export const STUDIO_SECTIONS: readonly FounderNavItem[] = FOUNDER_PILLARS.flatMap((pillar) => pillar.items);

export function normalizeStudioPath(path: string): string {
  return path.startsWith("/studio") ? path.replace(/^\/studio/, "/admin") : path;
}

export function activeStudioHref(path: string): string {
  const normalized = normalizeStudioPath(path);
  const match = [...STUDIO_SECTIONS]
    .reverse()
    .find((s) => normalized === s.href || (s.href !== "/admin" && normalized.startsWith(`${s.href}/`)));
  return match?.href ?? "/admin";
}

export type CommandMatch = FounderNavItem & { pillar: string };

export function filterNavItems(query: string): CommandMatch[] {
  const needle = query.trim().toLowerCase();
  const all: CommandMatch[] = FOUNDER_PILLARS.flatMap((pillar) =>
    pillar.items.map((item) => ({ ...item, pillar: pillar.title })),
  );
  if (!needle) return all;
  return all.filter((item) => {
    const haystack = `${item.label} ${item.pillar} ${item.href} ${item.keywords}`.toLowerCase();
    return haystack.includes(needle);
  });
}
