"""Settled product notes per app (Kinnon's own words, newest wins). Shown in the refactor map and in
web/src/features/catalog.ts so every coding session reads them before touching the app. Never re-ask these."""

NOTES: dict[str, list[str]] = {
    "chat-ai": [
        "No member-facing bring-your-own-key (Kinnon, Dec 19 02:31 UTC).",
        "AI runs only through core/ai: an admin-managed pool of Ollama accounts and models, shown to members only as"
        " branded presets (HorseGPT Fast, Deep, Vision, Research); raw model ids never reach members (Dec 19 02:46).",
    ],
    "marketplace": [
        "Outside AI companies (Grok, Anthropic and others) are never offered natively or by member keys; they may sell"
        " only through the Marketplace, with HorseGPT's cut on each sale (later phase; Kinnon, Dec 19 02:37).",
        "Featured ads are free for everyone for now.",
    ],
    "invites-affiliates": [
        "Tracks every member's referral chain; commissions apply across subscriptions, Marketplace sales, AI plans and"
        " tools, sent out through outbound_events (Kinnon, Dec 19 02:37). The program's shape is settled.",
    ],
    "app-store": [
        "Planned shell app (Kinnon, Dec 19 02:33): browse and install mini-apps, pin them to the Social and Home dock,"
        " and a review queue for new apps. Built in Phase 7, after Phase 6 (Kinnon, Dec 19 03:03). Until then"
        " social-feed and app-shell must not build their own pinned-apps table.",
        "Owns Public API and integrations ('Integrations and API') as its developer kit; PARKED for now"
        " (Dec 19 03:03).",
        "Paid outside apps and AI vendors list through the Marketplace with the platform cut; invites-affiliates"
        " commissions apply to those sales.",
    ],
    "uploads-documents": [
        "The old extract-upload server function (direct Gemini calls, no usage ledger) was retired Dec 19 on Kinnon's"
        " yes; every upload read goes through core/ai.",
    ],
}
