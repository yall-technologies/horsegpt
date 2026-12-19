"""How each app ranks. Scores 1-5, set by hand from the evidence named in `why` (Dec 19, 2026):
  kinnon  = his own words and the North Star (counted twice)
  demand  = how many of the 596 competitor apps and sites have its top feature (catalog section 4.21):
            150+ = 5, 80-149 = 4, 50-79 = 3, 20-49 = 2, under 20 = 1
  risk    = how much launch risk sits in it (stop-ships, money, minors, AI spend)
  needed  = how many other apps lean on it
rank score = 2*kinnon + demand + risk + needed (max 25)."""

APPS: dict[str, dict] = {
    "chat-ai": dict(kind="member", kinnon=5, demand=3, risk=5, needed=5, top=("AI features", 54),
        why="The front door (North Star). $500 cap checked only on chat; prompts still in code."),
    "social-feed": dict(kind="member", kinnon=5, demand=5, risk=3, needed=3, top=("Social feed, community", 161),
        why="Kinnon: social is its own app. Followers share contact list (non-negotiable 2.79); minors rule."),
    "messages": dict(kind="member", kinnon=4, demand=4, risk=4, needed=2, top=("Messaging", 79),
        why="No adult-to-minor private messages; parent can see; never used for AI training."),
    "my-horses": dict(kind="member", kinnon=5, demand=4, risk=2, needed=5, top=("Horse profile", 88),
        why="Horse profiles, pedigree, ownership shares; every other horse app hangs off it."),
    "horse-health": dict(kind="member", kinnon=4, demand=4, risk=3, needed=2, top=("Farrier and shoeing schedule", 122),
        why="Vaccines, Coggins, farrier, meds, vet log; Coggins reader spends AI without the cap."),
    "today-reminders": dict(kind="member", kinnon=4, demand=5, risk=2, needed=3, top=("Reminders and notifications", 187),
        why="Most common feature in the whole market; the daily home screen."),
    "barn-manager": dict(kind="member", kinnon=4, demand=4, risk=2, needed=2, top=("Shared barn calendar", 130),
        why="Ranch and barn operations, many locations in one operation, workers, gloves-on phone use."),
    "results-standings": dict(kind="member", kinnon=5, demand=5, risk=4, needed=4, top=("Results, placings and run times", 185),
        why="Answers from real results; producers' data; WPRA money double count to recheck."),
    "events-entries": dict(kind="member", kinnon=4, demand=4, risk=2, needed=3, top=("Online event entries", 86),
        why="Find and enter events, show-day planner, tickets, stalls."),
    "producer-office": dict(kind="member", kinnon=3, demand=2, risk=2, needed=2, top=("Payout and prize calculators", 7),
        why="Producers run events and send results in; feeds Results."),
    "breeding-stallions": dict(kind="member", kinnon=3, demand=3, risk=1, needed=2, top=("Breeding records", 77),
        why="Breeding, mares, foaling, stallions, incentives and futurity deadlines."),
    "marketplace": dict(kind="member", kinnon=3, demand=3, risk=3, needed=2, top=("Classifieds and horses for sale", 52),
        why="Classifieds, sale results, auctions; real paid sales carry commissions."),
    "directory-services": dict(kind="member", kinnon=4, demand=3, risk=2, needed=2, top=("Lesson and appointment booking", 76),
        why="Business directory on day one with claim this business; find a pro; jobs; booking."),
    "riding-training": dict(kind="member", kinnon=3, demand=3, risk=2, needed=1, top=("GPS ride tracking", 65),
        why="Ride log, goals, coaching, lesson horses, rider safety sharing."),
    "video-ai": dict(kind="member", kinnon=3, demand=3, risk=3, needed=1, top=("AI features (chat, image or video AI)", 54),
        why="Barrel run clock, gait check; vision review spends AI without the cap."),
    "learn": dict(kind="member", kinnon=3, demand=2, risk=2, needed=1, top=("Online training courses", 8),
        why="Courses, creators selling lessons (14-day hold, PAY-1), news, rulebooks."),
    "money": dict(kind="member", kinnon=3, demand=3, risk=2, needed=1, top=("Invoicing clients", 66),
        why="Expenses, invoices, bills, tax help for horse owners and barns."),
    "travel-hauling": dict(kind="member", kinnon=2, demand=2, risk=1, needed=1, top=("Travel and hauling checklists", 24),
        why="Hauling plans, load board, weather, travel stops."),
    "racing-fan": dict(kind="member", kinnon=3, demand=1, risk=3, needed=1, top=("Racing picks and handicapping", 8),
        why="Race picks for fun and points only (BET-1); fan games; day one, not cut."),
    "cattle-stock": dict(kind="member", kinnon=2, demand=1, risk=1, needed=1, top=("(no competitor column)", 0),
        why="Cattle and stock for roping and ranch work."),
    "tools": dict(kind="member", kinnon=2, demand=2, risk=1, needed=1, top=("Feed ration, payout and other calculators", 7),
        why="Calculators, arena designer, print pages."),
    "invites-affiliates": dict(kind="member", kinnon=5, demand=1, risk=4, needed=4, top=("(HorseGPT's own: invite-only)", 0),
        why="Invite-only; the invite is the referral record; commissions coming soon; invite hint leak to check."),
    "uploads-documents": dict(kind="member", kinnon=4, demand=4, risk=5, needed=4, top=("Document storage", 96),
        why="Upload anything, AI reads it, links it to the horse; not linked today; reader spends without cap."),
    "accounts-signin": dict(kind="platform", kinnon=5, demand=2, risk=5, needed=5, top=("Roles and permissions", 35),
        why="Phone as main ID, minors and parents, roles; every app needs it."),
    "plans-billing": dict(kind="platform", kinnon=4, demand=3, risk=5, needed=4, top=("Free trial", 67),
        why="6 plans by Stripe; money path not proven; test mode."),
    "admin-support": dict(kind="platform", kinnon=3, demand=2, risk=3, needed=3, top=("Customer support", 36),
        why="Admin queue, AI support first, switches, evening report."),
    "trust-safety": dict(kind="platform", kinnon=5, demand=1, risk=5, needed=5, top=("(rules, not a competitor feature)", 0),
        why="Legal pages, privacy, data download and delete, AI training opt-out, blocks and reports."),
}


def score(name: str) -> int:
    a = APPS[name]
    return 2 * a["kinnon"] + a["demand"] + a["risk"] + a["needed"]


def ranked() -> list[str]:
    return sorted(APPS, key=lambda n: (-score(n), n))
