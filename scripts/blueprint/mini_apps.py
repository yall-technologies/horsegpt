"""Which mini-app each web/ file belongs to. One table, first match wins. Edit here, then re-run
refactor_map.py. Keys are the path piece that names the feature (see feature_key)."""
import re

MINI_APPS: list[tuple[str, str]] = [
    ("chat-ai", r"^(chat|ai|agent|ai-.*|answer-.*|citations|chat-.*|fact-.*|model-route|web-search|research-memory"
                r"|helper-.*|page-helper|wiki.*|search|search-filter|shared-cache|knowledge|load-knowledge|answer-test|agent-.*|ask-ai-actions|scrub|research|chat-quality)$"),
    ("auth-onboarding", r"^(auth|sign-in|join|setup.*|forgot-password|reset-password|reactivate|invite-only|oauth-buttons"
                        r"|account|account-form|settings|prefs|parent|profile-form|ai-training-form|ai-training|code-entry|seed-test-member|minor|parent-close|seed-parent|phone-signup|oauth|auth-redirects|phone|member)$"),
    ("affiliates-invites", r"^(invite|invites|invite-maker|link-actions|links|commission-events|invite-mailer)$"),
    ("billing-stripe", r"^(billing|stripe.*|plans|money.*|invoices|expense-csv|learn-pay|w2d-pay|screens-plans)$"),
    ("admin-ops", r"^(admin.*|audit|support|feedback.*|report-form|switches.*|analytics.*|track|sentry-options|legal.*"
                  r"|privacy|terms|help|cookie-notice|legal-request-form|legal-text|safe|block-button|trust|safety)$"),
    ("uploads-records", r"^(uploads.*|records|app-records|extract.*|pdf-.*|heic-.*|photo-tools|horse-files|coggins-scan|record-flow)$"),
    ("horses-registry", r"^(horse|horses|horse-names|name-variants|registry.*|genetics|sires|stallions|breeding|semen-log"
                        r"|incentives|claims|entities|entity-core|lesson-horses|my-horses-list|edit-horse|my-horse|horse-photo|foal-watch)$"),
    ("results-standings", r"^(results.*|add-results|standings|sport-results.*|csv-results|timing-import|rules|racing|race-picks)$"),
    ("health-care", r"^(health.*|care.*|vet|vaccines|shots.*|medicine.*|med-.*|first-aid|laminitis|outbreak|parasite|withdrawal"
                    r"|vitals.*|body-measure|nutrients|nutrient-check|ration|feed-deep|due.*|blanket|reminders|grazing-helper|mock-care|screens-care)$"),
    ("barn-ops", r"^(barn.*|arena|stock.*|inventory.*|tack-.*|gear.*|tools|quick-log.*|log|schedule-f|areas|weather.*|workload"
                 r"|waiver.*|travel.*|calendar.*|calendar-feed|goals|needs-you|today|rounds|stall-card|units.*|w2b.*|cron|forecast|place-from-address|gpx|hourly)$"),
    ("riding-training", r"^(ride.*|riding|coaching|lesson|learn.*|video|vision|book|booking.*|bookings|run-timer|dressage-player|run-clock.*|barrel-gates|barrels-header|poles-semicolon|timer-printout|make-run-clock-video)$"),
    ("events-producers", r"^(event.*|events.*|producer.*|program.*|fan|sponsors|claim-website-check)$"),
    ("market-business", r"^(market.*|sales.*|auction.*|jobs|services|business.*|businesses|directory.*|mock-wave4)$"),
    ("social-feed", r"^(feed|posts|community.*|groups.*|social.*|people|person|profiles|members|messages|meet|follow|connect"
                    r"|news.*|notifications|handles|member-handle|unread|page-people|news|private-test|podcast|rss)$"),
]

CORE = r"^(supabase|env|tz|states|i18n|email|user-cache|ui|shell|layout|error|loading|fonts|offline|proxy|instrumentation.*" \
       r"|db|context|stamp|nav-links|site-footer|logo|public-page|copy-button|confirm-button|install-button|sw-register" \
       r"|offline-banner|dom-translate|global-error|print|package|package-lock|tsconfig|\.env\.example|\.gitignore|AGENTS|nav|keyboard-fit|spanish-all|next-env|next.config|postcss.config|eslint.*|playwright.*|page|not-found|manifest|globals|icon)$"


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
        return re.sub(r"^(screens|videos|mock)-(w\d+[a-z]?-|wave\d+-|r\d+)?", "", parts[1]) if len(parts) > 1 else parts[0]
    return parts[0]


def mini_app_of(path: str) -> str:
    parts = path.split("/")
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
