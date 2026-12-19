// Mini-App Boundary Law (Dec 18, 2026). Do not weaken without Kinnon's yes by name.
// A mini-app lives in src/features/<name>/ and shares src/core/ (auth, db, config, observability).
// Each mini-app has two public doors (Next.js needs both): index.ts, safe to import anywhere, including
// screens that run on the phone; server.ts, server-only code (pages, data loaders). Nothing else is public.
// That index.ts stays phone-safe is checked by scripts/client_door.py (it needs to know "use server" files).
/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: "mini-app-reaches-into-another",
      comment: "A mini-app may use another mini-app only through its public index.ts or server.ts.",
      severity: "error",
      from: { path: "^src/features/([^/]+)/" },
      to: { path: "^src/features/([^/]+)/", pathNot: ["^src/features/$1/", "^src/features/[^/]+/(index|server)\\.ts$"] },
    },
    {
      name: "core-imports-a-mini-app",
      comment: "core/ is shared by every mini-app, so it may never depend on one.",
      severity: "error",
      from: { path: "^src/core/" },
      to: { path: "^src/features/" },
    },
    {
      name: "old-code-reaches-into-a-mini-app",
      comment: "Screens and old folders may use a mini-app only through its index.ts or server.ts.",
      severity: "error",
      from: { pathNot: "^src/" },
      to: { path: "^src/features/[^/]+/", pathNot: "^src/features/[^/]+/(index|server)\\.ts$" },
    },
    {
      name: "no-ai-sdk-outside-core",
      comment: "AI vendor SDKs live only in src/core/ai (LLMProviderPort). Apps import @core/ai or @core/ai/sdk-types.",
      severity: "error",
      from: { pathNot: "^src/core/ai/" },
      to: { path: "node_modules/(ai|@ai-sdk/[^/]+|openai|@anthropic-ai/[^/]+|@google/genai|ollama)/" },
    },
    {
      name: "no-circular",
      comment: "Import loops make splitting files unsafe.",
      severity: "error",
      from: {},
      to: { circular: true },
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    exclude: { path: "^(\\.next|supabase/functions|supabase/migrations|supabase/undo)" },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: "tsconfig.json" },
    enhancedResolveOptions: { exportsFields: ["exports"], conditionNames: ["import", "require", "node", "default"], extensions: [".ts", ".tsx", ".js", ".mjs", ".cjs"] },
  },
};
