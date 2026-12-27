"""Build (refactor) order for the apps, in phases. Rank comes from ranking.py; order also weighs what
each app depends on and size. Every app is day one: order is sequence, never a cut (Kinnon, Dec 15)."""

PHASES: list[tuple[str, str, list[str]]] = [
    (
        "0 Prove the loop",
        "Small, high-ranked app with no file over 300 lines: proves the refactor loop safely.",
        ["invites-affiliates"],
    ),
    (
        "1 Shared foundation",
        "Every app leans on these; move them once so the others import one clean core.",
        ["core", "app-shell", "accounts-signin", "trust-safety", "safety", "plans-billing"],
    ),
    (
        "2 Front door",
        "The AI chat and the uploads it reads; the $500 cap gap is fixed here.",
        ["chat-ai", "uploads-documents"],
    ),
    (
        "3 Horses, results and people",
        "The rest of the top 10: what chat answers from and where people meet.",
        ["my-horses", "results-standings", "social-feed", "messages", "corral", "clubs"],
    ),
    (
        "4 Daily use",
        "What members open every day at the barn and at events.",
        [
            "today-reminders", "horse-health", "barn-manager", "events-entries",
            "directory-services", "horsepages", "academy", "proactive-ai",
        ],
    ),
    (
        "5 Business and sport",
        "Ranked 16 to 24.",
        [
            "admin-studio",
            "admin-support",
            "marketplace",
            "video-ai",
            "breeding-stallions",
            "money",
            "producer-office",
            "riding-training",
            "showoffice",
            "runclock",
            "ridelog",
            "posttime",
            "rideout",
            "prodesk",
            "feed-tack-store",
            "learn",
            "racing-fan",
            "crm",
            "business-studio",
            "yallsify",
            "knowledge-vaults",
            "ingestion",
        ],
    ),
    (
        "6 Helpers",
        "Ranked 25 to 27, plus shared test tooling.",
        ["tools", "travel-hauling", "cattle-stock", "test-tooling", "open-ag",
         "stablebook", "papertrail", "vetvault", "barnboss", "stallionrow", "daysheet", "haulroute",
         "ranchsky", "herdbook", "acrebook", "hayfield", "homestead", "barnpets", "safehaven",
         "ranchwatch", "barnkit", "brandbook"],
    ),
    (
        "7 App Store",
        "After Phase 6, once every app has its manifest.ts and features/catalog.ts lists them all"
        " (Kinnon, Dec 19 03:03).",
        ["app-store"],
    ),
]

ORDER: list[tuple[str, str]] = [(app, f"Phase {phase}: {why}") for phase, why, apps in PHASES for app in apps]

NOT_REFACTORED: dict[str, str] = {
    "database": "exempt: migrations, undo files and data loads; handled by the database road work (SYNC-1),"
    " not this refactor",
    "mail-fleet": "no code in web/: mail and fleet_ops are other systems' database sections;"
    " leave alone without Kinnon's yes",
    "yalls-cash-wallet": "separate system (Yalls Cash); commissions pay out there, not in this repo",
}

DONE: dict[str, str] = {
    "core": (
        "refactored Dec 19, 2026: web/src/core/{ui,data,supabase,email,i18n,config,plans} (design pieces, database "
        "client and safe reads, sign-in clients, email, English and Spanish, env, time zone, US states, short cache); "
        "imports no app; boundaries + client doors pass, 0 type errors in its files. Next.js files that must sit at "
        "fixed places (app/layout, error, loading, not-found, proxy.ts, instrumentation, configs, public/) stay. "
        "mock-supabase.mjs split under 300 (seed in mock-seed-results.mjs). lib/data/context.ts was mis-filed here "
        "(care screens) and now belongs to horse-health."
    ),
    "app-shell": (
        "refactored Dec 19, 2026: web/src/features/app-shell (side menu, top bar, tab bar, account menu, public page "
        "frame, footer, cookie notice, offline and install helpers, nav list). Split from core because it uses other "
        "apps (sign out, chat list, unread count, feedback), and core may never import an app. Drift: chat-history "
        "stays in components/shell (owned by chat-ai) until chat-ai moves."
    ),
    "accounts-signin": (
        "refactored Dec 19, 2026: web/src/features/accounts-signin (sign in by email or phone, invite join, setup "
        "form and chat, backup email, password reset, close and reactivate, profile, cell number, AI training "
        "switch, parent and child screens, units and calendar-link settings); one action per file; setup-chat and "
        "setup-questions split under 300; eslint + boundaries + client doors pass, 0 type errors in its files, unit "
        "tests 762/762, next build passes, local row-security tests pass. Drift: the page and callback route files "
        "stay in web/app as thin wrappers; settings page reads riding and barn parts not yet moved."
    ),
    "plans-billing": (
        "refactored Dec 19, 2026: web/src/features/plans-billing (plans page, checkout, portal, Stripe "
        "webhook, learn and ticket payments, gift checkout); eslint + boundaries + client doors pass, 0 type "
        "errors in its files, unit tests 762/762, next build passes, local row-security tests pass. 'What "
        "HorseGPT replaces' moved to src/core/plans (invites reads it too). Drift: two Stripe clients (plans "
        "vs gifts) and two webhooks (Next route vs server function stripe-webhook) are duplicates to merge; "
        "rls_billing_admin split into 4 parts under 300 (Dec 19)."
    ),
    "trust-safety": (
        "refactored Dec 19, 2026: web/src/features/trust-safety (legal pages, help, reports, blocks, who has me);"
        " eslint + boundaries + client doors pass, 0 type errors in its files, unit tests 762/762, next build passes."
        " privacy/terms redirects and loading screens stay as route files."
    ),
    "chat-ai": (
        "refactored Dec 19, 2026 (Phase 2, side branch wip/phase2-chat-ai): web/src/features/chat-ai with two doors;"
        " AI gateway in src/core/ai (LLMProviderPort, SSRF block, prompts and live settings read from the database)."
        " Held change files wait for the database history cleanup."
    ),
    "uploads-documents": (
        "refactored Dec 19, 2026 (Phase 2, side branch wip/phase2-chat-ai): web/src/features/uploads-documents with"
        " two doors, 0 type errors, scoped eslint clean, unit tests 771/771; review builder split into"
        " domain/proposal; reader prompts in held change file 20261219042300; extract-upload server function retired."
    ),
    "invites-affiliates": (
        "refactored Dec 19, 2026: web/src/features/invites-affiliates;"
        " gate eslint + boundaries pass, 0 type errors in its files,"
        " unit tests 762/762, next build passes."
        " Drift: its 2 server functions (invite-mailer, commission-events) are still not deployed"
        " and stay in web/supabase/functions."
        " The record 'Link to' picker (links) was mis-filed here and moved to uploads-documents."
    ),
    "admin-studio": (
        "built Dec 20, 2026: web/src/features/admin-studio (asks, feature_flags switches, rule modes);"
        " UUID ask ledger in 20261220010000; admin.horsegpt.com serves this board."
    ),
    "knowledge-vaults": "built Dec 21, 2026: Lane 5 knowledge vaults",
    "proactive-ai": "built Dec 21, 2026: Lane 5 proactive cards",
    "open-ag": "built Dec 21, 2026: Lane 5 Open Ag",
    "ingestion": "built Dec 21, 2026: Lane 5 ingestion",
    "admin-support": (
        "refactored Dec 19, 2026: web/src/features/admin-support (admin board, member support, analytics,"
        " feedback, Sentry scrubbing); one action per file; eslint + boundaries + typecheck pass, unit tests"
        " 785/785. Drift: web/app/(app)/admin, /support and /audit route files stay as thin wrappers;"
        " web/supabase/migrations stay where the database pipeline reads them. The shared switch reader moved"
        " to web/src/core/switches so chat, uploads and plans can read it without loading the admin pages."
        " Directory admin still reads lib/directory-admin until directory-services moves."
    ),
}
