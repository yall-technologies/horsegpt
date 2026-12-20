"""Which mini-app each web/ file belongs to. One table, first match wins. Edit here, then re-run
refactor_map.py. Keys are the path piece that names the feature (see feature_key)."""

import re

MINI_APPS: list[tuple[str, str]] = [
    # Member apps (Kinnon, Dec 19: AI chat and social are apps; many features are their own apps)
    (
        "chat-ai",
        r"^(chat|ai|agent|ai-actions|ai-cost|ai-usage|answer-.*|citations|chat-.*|fact-.*|model-route|web-search"
        r"|research-memory|research|helper-.*|page-helper|wiki.*|search|search-filter|shared-cache|knowledge"
        r"|load-knowledge|answer-test|agent-.*|ask-ai-actions|chat-quality)$",
    ),
    ("messages", r"^(messages|unread|dm.*)$"),
    ("invites-affiliates", r"^(invite|invites|invite-maker|invite-message|commission-events|invite-mailer)$"),
    (
        "uploads-documents",
        r"^(uploads.*|records|app-records|extract.*|pdf-.*|heic-.*|photo-tools|horse-files|record-flow"
        r"|coggins-scan|connect|links|link-actions)$",
    ),
    (
        "video-ai",
        r"^(video|vision|run-clock.*|barrel-gates|barrels-header|poles-semicolon|timer-printout|make-run-clock-video)$",
    ),
    ("racing-fan", r"^(racing|race-picks|fan)$"),
    ("results-standings", r"^(results.*|add-results|standings|sport-results.*|csv-results|timing-import)$"),
    ("producer-office", r"^(producer.*|sponsors)$"),
    ("events-entries", r"^(event|events|event-(?!auctions).*|events-.*|programs?|program-.*)$"),
    ("breeding-stallions", r"^(breeding|stallions|sires|semen-log|incentives|foal-watch|genetics)$"),
    (
        "my-horses",
        r"^(horse|horses|horse-names|name-variants|registry.*|entities|entity-core|my-horses-list|edit-horse"
        r"|my-horse|horse-photo|claims)$",
    ),
    (
        "horse-health",
        r"^(health.*|care.*|vet|vaccines|shots.*|medicine.*|med-.*|first-aid|laminitis|outbreak|parasite"
        r"|withdrawal|vitals.*|body-measure|nutrients|nutrient-check|ration|feed-deep|blanket|grazing-helper"
        r"|mock-care|screens-care)$",
    ),
    ("today-reminders", r"^(today|reminders|calendar.*|needs-you|due.*|notifications|cron)$"),
    (
        "barn-manager",
        r"^(barn.*|arena|inventory.*|tack-.*|gear.*|quick-log.*|log|areas|workload|waiver.*|rounds|stall-card"
        r"|w2b.*|units.*)$",
    ),
    ("cattle-stock", r"^(stock.*)$"),
    ("money", r"^(money.*|invoices|expense-csv|schedule-f)$"),
    ("riding-training", r"^(ride.*|riding|coaching|lesson|lesson-horses|goals|run-timer|dressage-player)$"),
    ("learn", r"^(learn(?!-pay).*|news.*|rules|podcast|rss)$"),
    ("marketplace", r"^(market.*|sales.*|auction.*|event-auctions|mock-wave4)$"),
    (
        "directory-services",
        r"^(business.*|businesses|directory.*|services|jobs|book|booking.*|bookings|claim-website-check)$",
    ),
    ("travel-hauling", r"^(travel.*|weather.*|forecast|place-from-address|gpx|hourly)$"),
    ("tools", r"^(tools|print)$"),
    (
        "social-feed",
        r"^(feed|posts|community.*|groups.*|social.*|people|person|profiles|members|meet|follow|handles"
        r"|member-handle|page-people|private-test)$",
    ),
    # Platform apps every member app shares
    (
        "accounts-signin",
        r"^(auth|sign-in|join|setup.*|forgot-password|reset-password|reactivate|invite-only|oauth-buttons"
        r"|account|account-form|settings|prefs|parent|profile-form|ai-training-form|ai-training|code-entry"
        r"|seed-test-member|minor|parent-close|seed-parent|phone-signup|oauth|auth-redirects|phone|member)$",
    ),
    ("plans-billing", r"^(billing|stripe.*|plans|learn-pay|w2d-pay|screens-plans|pay)$"),
    (
        "admin-studio",
        r"^(asks|studio-.*)$",
    ),
    (
        "admin-support",
        r"^(admin.*|audit|support|feedback.*|switches.*|analytics.*|track|sentry-options"
        r"|email-analytics)$",
    ),
    (
        "trust-safety",
        r"^(legal.*|privacy|terms|help|cookie-notice|legal-request-form|legal-text|safety|block-button|trust|report-form"
        r"|security|scrub)$",
    ),
]

CORE = (
    r"^(supabase|env|tz|states|i18n|email|user-cache|ui|shell|layout|error|loading|fonts|offline|proxy|instrumentation.*"
    r"|db|context|stamp|nav-links|site-footer|logo|public-page|copy-button|confirm-button|install-button|sw-register"
    r"|offline-banner|dom-translate|safe|\.dependency-cruiser|global-error|print|package|package-lock|tsconfig|\.env\.example|\.gitignore|AGENTS|nav|keyboard-fit|spanish-all|next-env|next.config|postcss.config|eslint.*|playwright.*|page|not-found|manifest|globals|icon)$"
)


def feature_key(path: str) -> str:
    """web/ relative path -> the piece that names its feature."""
    p = re.sub(r"\.(tsx?|mjs|cjs|js|css|json|md)$", "", path)
    parts = p.split("/")
    if parts[0] == "app":
        rest = parts[1:]
        if rest and rest[0] == "(app)":
            rest = rest[1:]
        if rest and rest[0] == "api":
            rest = rest[1:]
        return rest[0] if rest else "layout"
    if parts[0] in ("components", "lib") and len(parts) > 2 and parts[1] == "data":
        return parts[2]
    if parts[0] in ("components", "lib", "types"):
        return parts[1]
    if parts[0] == "tests":
        name = parts[-1].split(".")[0]
        return re.sub(r"^(wave\d+-|w\d+[a-z]?-)", "", name)
    if parts[0] == "supabase" and len(parts) > 2 and parts[1] == "functions":
        return parts[2]
    if parts[0] == "supabase" and len(parts) > 2 and parts[1] == "test":
        return re.sub(r"^rls_(wave\d+_)?", "", parts[2]).split("_")[0]
    if parts[0] == "scripts":
        return (
            re.sub(r"^(screens|videos|mock)-(w\d+[a-z]?-|wave\d+-|r\d+)?", "", parts[1]) if len(parts) > 1 else parts[0]
        )
    return parts[0]


# Files whose folder name points at the wrong app (checked by hand when the app was rebuilt).
PATH_OWNER = {
    "components/billing/owner-forms.tsx": "barn-manager",  # barn billing forms, not member plans
    "lib/data/context.ts": "horse-health",  # care screens' shared reads, not core
    "components/shell/chat-history.tsx": "chat-ai",  # the chat list in the side menu
}


def mini_app_of(path: str) -> str:
    if path in PATH_OWNER:
        return PATH_OWNER[path]
    parts = path.split("/")
    if parts[0] == "src" and len(parts) > 2:
        return parts[2] if parts[1] == "features" else "core"  # already moved: the folder is the app
    if parts[0] == "supabase" and parts[1] not in ("functions", "test"):
        return "database"  # migrations, undo, registry loads: owned by the database road work, exempt here
    key = feature_key(path)
    for name, rx in MINI_APPS:
        if re.match(rx, key):
            return name
    if re.match(CORE, key) or parts[0] in ("public", "types"):
        return "core"
    if parts[0] in ("tests", "scripts") or parts[0] == "supabase":
        return "test-tooling"
    return "unassigned"
