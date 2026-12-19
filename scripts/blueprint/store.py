"""App Store identity per module (Kinnon's names, Dec 19, 2026) and which back-end layers each plugs into.
The one home for these values: catalog_ts.py writes them into web/src/features/catalog.ts, and each built app's
manifest.ts reads its row from there. Icons: iconAsset is the planned path; no SVG is drawn yet."""

TEAL, GOLD, CREAM, SLATE = "#0B6E66", "#F2C14E", "#F8F4EA", "#14201F"
NAME_MAX = 30  # store name and tagline (Apple subtitle length)
DOCK_LABEL_FIT = 12  # longer names may be cut short under a phone icon: warned, not failed

# id: (storeName, tagline, category, iconConcept, background, age, permissions, universalPath)
_VISIBLE = {
    "chat-ai": ("HorseGPT", "Ask anything about horses", "AI & Search",
                "Gold rope knot and sparkle", TEAL, "4+", ["microphone"], "/chat"),
    "social-feed": ("Corral", "Posts, groups & horse people", "Community",
                    "Cream wooden gate and horseshoe", TEAL, "13+", ["photos", "notifications"], "/feed"),
    "messages": ("BarnLine", "Private chats & barn DMs", "Community",
                 "Cream chat bubble with rope trim", TEAL, "13+", ["notifications", "microphone"], "/messages"),
    "my-horses": ("StableBook", "Profiles, pedigrees & shares", "Horses",
                  "Cream horse head crest", TEAL, "4+", ["photos"], "/horses"),
    "horse-health": ("VetVault", "Coggins, shots & care logs", "Barn & Care",
                     "Teal medical cross and hoof print", CREAM, "4+", ["notifications"], "/health"),
    "uploads-documents": ("PaperTrail", "Scan Coggins, files & records", "Tools",
                          "Gold scanner frame and document", SLATE, "4+", ["camera", "photos", "files"], "/uploads"),
    "barn-manager": ("BarnBoss", "Stalls, chores & team rounds", "Barn & Care",
                     "Gold barn roof and checklist", SLATE, "4+", ["notifications"], "/barn"),
    "today-reminders": ("DaySheet", "Daily tasks, alerts & schedule", "Barn & Care",
                        "Cream calendar tear-sheet and gold pin", TEAL, "4+", ["notifications"], "/today"),
    "results-standings": ("StatBook", "Run times, standings & payouts", "Events",
                          "Gold stopwatch and ribbon", SLATE, "4+", [], "/results"),
    "events-entries": ("ShowDay", "Find shows, enter & stall up", "Events",
                       "Cream ticket stub and star", TEAL, "4+", ["location", "notifications"], "/events"),
    "producer-office": ("ShowOffice", "Draws, payouts & check-in", "Business",
                        "Gold clipboard and trophy", SLATE, "13+", ["camera"], "/producer"),
    "riding-training": ("RideLog", "Rides, goals & coach notes", "Horses",
                        "Cream stirrup and route arc", SLATE, "4+", ["location"], "/ride"),
    "video-ai": ("RunClock", "Video run clock & gait AI", "AI & Search",
                 "Play triangle and timer ring", GOLD, "4+", ["camera", "photos"], "/video"),
    "breeding-stallions": ("StallionRow", "Sires, mares & futurities", "Horses",
                           "Mare and foal silhouette", CREAM, "4+", ["notifications"], "/breeding"),
    "directory-services": ("HorsePages", "Find vets, farriers & pros", "Community",
                           "Teal map pin and horseshoe", CREAM, "4+", ["location"], "/directory"),
    "marketplace": ("TradingPost", "Horses, tack, trailers & AI", "Business",
                    "Gold price tag with rope border", SLATE, "13+", ["photos"], "/market"),
    "money": ("BarnLedger", "Expenses, bills & invoices", "Business",
              "Cream ledger book and gold coin", TEAL, "13+", ["camera"], "/money"),
    "learn": ("SaddleAcademy", "Lessons, rules & horse news", "Community",
              "Open book and gold bookmark", TEAL, "4+", [], "/learn"),
    "racing-fan": ("PostTime", "Free race picks & fan points", "Events",
                   "Checkered flag and horse badge", GOLD, "13+", ["notifications"], "/racing"),
    "tools": ("BarnKit", "Calculators, arena & timers", "Tools",
              "Gold ruler and stopwatch", SLATE, "4+", [], "/tools"),
    "travel-hauling": ("HaulRoute", "Trips, stops & haul weather", "Tools",
                       "Cream horse trailer and route line", TEAL, "4+", ["location"], "/travel"),
    "cattle-stock": ("HerdBook", "Stock, roping cattle & rest", "Barn & Care",
                     "Cream ear-tag badge", TEAL, "4+", ["camera"], "/stock"),
    "invites-affiliates": ("InviteClub", "Invite friends & earn rewards", "Business",
                           "Gold ticket and link chain", CREAM, "13+", ["contacts"], "/invite"),
    "app-store": ("App Store", "Install & pin HorseGPT apps", "Tools",
                  "2x2 grid of tiny squircle pins", TEAL, "4+", [], "/apps"),
}
# Built-in account and settings screens, and internal plumbing: never listed in the store.
_HIDDEN = {
    "accounts-signin": ("My Account", "Sign-in, profile & parent view", "/account"),
    "trust-safety": ("Safety Center", "Privacy, blocks & reports", "/safety"),
    "plans-billing": ("Membership", "Plans, AI limits & billing", "/plans"),
    "admin-support": ("Admin Studio", "Owner controls & support", "/admin"),
    "app-shell": ("App Shell", "Menu, dock & top bar", "/"),
    "core": ("Core", "Shared kernel", ""),
    "test-tooling": ("Test Tooling", "Automated tests & local stack", ""),
}

# Back-end layers each module plugs a panel into (Kinnon's table, Dec 19, plus the apps that hold platform rules).
BACK_END: dict[str, list[str]] = {
    "admin-support": ["platform"], "chat-ai": ["platform"], "plans-billing": ["platform"],
    "trust-safety": ["platform"], "invites-affiliates": ["platform"], "accounts-signin": ["platform"],
    "barn-manager": ["workspace"], "producer-office": ["workspace"], "directory-services": ["workspace"],
    "cattle-stock": ["workspace"], "learn": ["workspace"], "marketplace": ["workspace", "partner"],
    "app-store": ["platform", "partner"],
}


def _row(name, tagline, cat, concept, bg, age, perms, path, app, hidden) -> dict:
    return {
        "storeName": name, "tagline": tagline, "storeCategory": cat, "iconConcept": concept,
        "iconAsset": f"/icons/apps/{app}.svg", "iconBgHex": bg, "ageRating": age, "developerType": "first_party",
        "requiredPermissions": perms, "universalPath": path, "pinnableToSocial": not hidden, "hiddenFromStore": hidden,
    }


STORE: dict[str, dict] = {
    **{app: _row(*v, app, False) for app, v in _VISIBLE.items()},
    **{app: _row(n, t, "Tools", "Built in, no pin", SLATE, "4+", [], p, app, True)
       for app, (n, t, p) in _HIDDEN.items()},
}


def problems() -> list[str]:
    """Hard rules: lengths, unique names, every visible app has a home path."""
    out, seen = [], {}
    for app, s in STORE.items():
        for field in ("storeName", "tagline"):
            if len(s[field]) > NAME_MAX:
                out.append(f"{app}: {field} over {NAME_MAX} letters")
        if s["storeName"] in seen:
            out.append(f"{app}: store name {s['storeName']} also used by {seen[s['storeName']]}")
        seen[s["storeName"]] = app
        if not s["hiddenFromStore"] and not s["universalPath"].startswith("/"):
            out.append(f"{app}: no universal path")
    return out


def warnings() -> list[str]:
    return [f"{a}: '{s['storeName']}' is {len(s['storeName'])} letters; may be cut short under a phone icon"
            for a, s in STORE.items() if not s["hiddenFromStore"] and len(s["storeName"]) > DOCK_LABEL_FIT]
