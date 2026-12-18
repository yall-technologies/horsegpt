// Mini-App Boundary Law (Dec 18, 2026). Do not weaken without Kinnon's yes by name.
// A mini-app lives in src/features/<name>/ and shares src/core/ (auth, db, config, observability).
/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: "mini-app-reaches-into-another",
      comment: "A mini-app may use another mini-app only through its public src/features/<name>/index.ts.",
      severity: "error",
      from: { path: "^src/features/([^/]+)/" },
      to: { path: "^src/features/([^/]+)/", pathNot: ["^src/features/$1/", "^src/features/[^/]+/index\\.ts$"] },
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
      comment: "Screens and old folders may use a mini-app only through its index.ts.",
      severity: "error",
      from: { pathNot: "^src/" },
      to: { path: "^src/features/[^/]+/", pathNot: "^src/features/[^/]+/index\\.ts$" },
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
    exclude: { path: "^(node_modules|\\.next|supabase/functions|supabase/migrations|supabase/undo)" },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: "tsconfig.json" },
    enhancedResolveOptions: { exportsFields: ["exports"], conditionNames: ["import", "require", "node", "default"], extensions: [".ts", ".tsx", ".js", ".mjs", ".cjs"] },
  },
};
