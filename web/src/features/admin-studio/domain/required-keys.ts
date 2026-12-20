// Names only. Values stay in Vercel, GitHub secrets, or a gitignored env file.
export type RequiredKey = {
  name: string;
  group: "supabase" | "vercel" | "ai" | "mcp";
  required: boolean;
  runtime: boolean;
  why: string;
};

export const REQUIRED_KEYS: readonly RequiredKey[] = [
  { name: "NEXT_PUBLIC_SUPABASE_URL", group: "supabase", required: true, runtime: true, why: "App database URL on Vercel" },
  { name: "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", group: "supabase", required: true, runtime: true, why: "Browser and server publishable key" },
  { name: "SUPABASE_SECRET_KEY", group: "supabase", required: true, runtime: true, why: "Server-only secret key" },
  { name: "SUPABASE_DB_URL", group: "supabase", required: true, runtime: false, why: "Owner db-apply pipeline only. Clone never writes live." },
  { name: "SUPABASE_DB_URL_READONLY", group: "supabase", required: true, runtime: false, why: "Read-only checks and the three-way match" },
  { name: "VERCEL_TOKEN", group: "vercel", required: true, runtime: false, why: "Deploy and three-way match" },
  { name: "VERCEL_PROJECT_ID", group: "vercel", required: true, runtime: false, why: "Which Vercel project to deploy" },
  { name: "VERCEL_TEAM_ID", group: "vercel", required: true, runtime: false, why: "Which Vercel team owns the project" },
  { name: "OLLAMA_API_KEY", group: "ai", required: true, runtime: true, why: "Platform fallback until Admin AI accounts has a usable account" },
  { name: "OLLAMA_API_KEY_BACKUP", group: "ai", required: false, runtime: true, why: "Backup platform AI key" },
  { name: "MCP_SERVERS", group: "mcp", required: false, runtime: true, why: "Comma-separated MCP server names. This repo ships no MCP pack." },
];

export function keyState(name: string, runtime: boolean, env: Record<string, string | undefined> = process.env): "present" | "missing" | "pipeline" {
  if (!runtime) return "pipeline";
  return env[name] ? "present" : "missing";
}
