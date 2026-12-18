"""Refactor order for the mini-apps (Kinnon picks the first; this is the proposal). One line each: why."""

ORDER: list[tuple[str, str]] = [
    ("affiliates-invites", "Smallest (10 files, none over 300): proves the refactor loop at lowest risk."),
    ("billing-stripe", "Small; money path not proven yet and 2 Stripe server functions never deployed (stop-ship area)."),
    ("chat-ai", "Highest stop-ship: the $500 cap is checked only on /api/chat; prompts still in code."),
    ("uploads-records", "Stop-ship area: uploads not linked to horses; extract-upload never deployed; 4 files over 300."),
    ("auth-onboarding", "Minors rule and phone sign-in live here; 2 files over 300."),
    ("admin-ops", "No files over 300; mostly moves."),
    ("results-standings", "No files over 300; WPRA double-count recheck lives here."),
    ("health-care", "2 files over 300."),
    ("events-producers", "6 files over 300."),
    ("market-business", "3 files over 300."),
    ("horses-registry", "5 files over 300."),
    ("social-feed", "5 files over 300."),
    ("riding-training", "6 files over 300; large."),
    ("barn-ops", "Largest (212 files, 7 over 300): last, once the loop is proven."),
    ("core", "Move shared auth, db, config and observability into web/src/core once mini-apps stop reaching into web/lib."),
    ("test-tooling", "Tests and stand-in scripts not tied to one mini-app; 8 over 300."),
]

NOT_REFACTORED: dict[str, str] = {
    "database": "exempt: migrations, undo files and data loads; handled by the database road work (SYNC-1), not this refactor",
    "mail-fleet": "no code in web/: mail and fleet_ops are other systems' database sections; leave alone without Kinnon's yes",
}
