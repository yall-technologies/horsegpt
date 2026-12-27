"""App Store identity per module and which back-end layers each plugs into. Names, taglines and pins are
PLACEHOLDERS (Kinnon, Dec 19 04:23: he renames them once each app works); approval says what he has checked off.
The one home for these values: catalog_ts.py writes them into web/src/features/catalog.ts, and each built app's
manifest.ts reads its row from there. Icons: iconAsset is the planned path; no SVG is drawn yet."""

from store_text import AGE_LOCKED_SECTIONS, APPROVAL, APPROVAL_VALUES, DESCRIPTION, PARENT_CAN_ENABLE_UNDER_13

TEAL, GOLD, CREAM, SLATE = "#0B6E66", "#F2C14E", "#F8F4EA", "#14201F"
NAME_MAX = 30  # store name and tagline (Apple subtitle length)

# id: (storeName, tagline, category, iconConcept, background, age, permissions, universalPath)
_VISIBLE = {
    "chat-ai": ("HorseGPT", "Ask anything about horses", "AI & Search",
                "Gold rope knot and sparkle", TEAL, "4+", ["microphone"], "/chat"),
    "social-feed": ("Corral", "Posts, groups & horse people", "Community",
                    "Cream wooden gate and horseshoe", TEAL, "13+", ["photos", "notifications"], "/feed"),
    "messages": ("BarnLine", "Private chats & barn DMs", "Community",
                 "Cream chat bubble with rope trim", TEAL, "13+", ["notifications", "microphone"], "/messages"),
    "my-horses": ("My horses", "Profiles, pedigrees & shares", "Horses",
                  "Cream horse head crest", TEAL, "4+", ["photos"], "/horses"),
    "horse-health": ("Horse health", "Coggins, shots & care logs", "Barn & Care",
                     "Teal medical cross and hoof print", TEAL, "4+", ["notifications"], "/health"),
    "uploads-documents": ("Uploads", "Scan Coggins, files & records", "Tools",
                          "Gold scanner frame and document", SLATE, "4+", ["camera", "photos", "files"], "/uploads"),
    "barn-manager": ("Barn manager", "Stalls, chores & team rounds", "Barn & Care",
                     "Gold barn roof and checklist", SLATE, "4+", ["notifications"], "/barn"),
    "today-reminders": ("Today", "Daily tasks, alerts & schedule", "Barn & Care",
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
    "breeding-stallions": ("Breeding", "Sires, mares & futurities", "Horses",
                           "Mare and foal silhouette", CREAM, "4+", ["notifications"], "/breeding"),
    "directory-services": ("HorsePages", "Find vets, farriers & pros", "Community",
                           "Teal map pin and horseshoe", TEAL, "9+", ["location"], "/directory"),
    "marketplace": ("TradingPost", "Horses, tack, trailers & AI", "Business",
                    "Gold price tag with rope border", SLATE, "16+", ["photos"], "/market"),
    "money": ("BarnLedger", "Expenses, bills & invoices", "Business",
              "Cream ledger book and gold coin", TEAL, "16+", ["camera"], "/money"),
    "learn": ("SaddleAcademy", "Lessons, rules & horse news", "Community",
              "Open book and gold bookmark", TEAL, "4+", [], "/learn"),
    "racing-fan": ("PostTime", "Free race picks & fan points", "Events",
                   "Checkered flag and horse badge", GOLD, "18+", ["notifications"], "/racing"),
    "tools": ("Tools", "Calculators, arena & timers", "Tools",
              "Gold ruler and stopwatch", SLATE, "4+", [], "/tools"),
    "travel-hauling": ("Travel", "Trips, stops & haul weather", "Tools",
                       "Cream horse trailer and route line", TEAL, "4+", ["location"], "/travel"),
    "cattle-stock": ("Cattle stock", "Stock, roping cattle & rest", "Barn & Care",
                     "Cream ear-tag badge", TEAL, "4+", ["camera"], "/stock"),
    "invites-affiliates": ("InviteClub", "Invite friends & earn rewards", "Business",
                           "Gold ticket and link chain", TEAL, "13+", ["contacts"], "/invite"),
    "corral": ("Barn Corral", "Posts, groups & live rooms", "Community",
               "Cream wooden gate", TEAL, "13+", ["photos", "notifications"], "/corral"),
    "horsepages": ("Open HorsePages", "Public barn & horse pages", "Community",
                   "Teal map pin", TEAL, "9+", ["location"], "/directory"),
    "crm": ("Follow CRM", "Follow people, barns & horses", "Business",
            "Cream ledger tab", TEAL, "13+", [], "/crm"),
    "business-studio": ("Owner Studio", "Codes, kits & schedulers", "Business",
                        "Gold clipboard", SLATE, "16+", [], "/business/studio"),
    "yallsify": ("Yallsify", "Hosted ranch sites", "Business",
                 "Cream barn roof", TEAL, "9+", [], "/sites"),
    "clubs": ("ClubBarn", "Club pages for barns", "Community",
              "Cream club badge", TEAL, "13+", [], "/clubs"),
    "academy": ("Barn Explainers", "Short barn skill videos", "Community",
                "Open book", TEAL, "4+", [], "/learn/academy"),
    "app-store": ("Apps", "Install & pin HorseGPT apps", "Tools",
                  "2x2 grid of tiny squircle pins", TEAL, "4+", [], "/apps"),
    "stablebook": ("StableBook", "Profiles, pedigrees & shares", "Horses",
                   "Cream horse head crest", TEAL, "4+", ["photos"], "/horses"),
    "papertrail": ("PaperTrail", "Scan Coggins, files & records", "Tools",
                   "Gold scanner frame and document", SLATE, "4+", ["camera", "photos", "files"], "/papers"),
    "vetvault": ("VetVault", "Coggins, shots & care logs", "Barn & Care",
                 "Teal medical cross and hoof print", TEAL, "4+", ["notifications"], "/vet/vault"),
    "barnboss": ("BarnBoss", "Stalls, chores & team rounds", "Barn & Care",
                 "Gold barn roof and checklist", SLATE, "4+", ["notifications"], "/barn/board"),
    "stallionrow": ("StallionRow", "Sires, mares & futurities", "Horses",
                    "Mare and foal silhouette", CREAM, "4+", ["notifications"], "/breeding/row"),
    "daysheet": ("DaySheet", "Daily tasks, alerts & schedule", "Barn & Care",
                 "Cream calendar tear-sheet and gold pin", TEAL, "4+", ["notifications"], "/today/sheet"),
    "haulroute": ("HaulRoute", "Trips, stops & haul weather", "Tools",
                  "Cream horse trailer and route line", TEAL, "4+", ["location"], "/haul"),
    "ranchsky": ("RanchSky", "Barn weather & care alerts", "Barn & Care",
                 "Cream cloud and teal pin", TEAL, "4+", ["location"], "/weather"),
    "herdbook": ("HerdBook", "Stock, roping cattle & rest", "Barn & Care",
                 "Cream ear-tag badge", TEAL, "4+", ["camera"], "/herd"),
    "acrebook": ("AcreBook", "Ranch, pasture & arena map", "Barn & Care",
                 "Gold fence line and field", SLATE, "4+", ["location"], "/acres"),
    "hayfield": ("HayField", "Hay lots, cut & stored tons", "Barn & Care",
                 "Cream bale and gold twine", TEAL, "4+", [], "/hay"),
    "homestead": ("Homestead", "Ranch house & home places", "Barn & Care",
                  "Cream house and teal door", TEAL, "4+", [], "/homestead"),
    "barnpets": ("BarnPets", "Barn dogs, cats & companions", "Horses",
                 "Cream paw and teal collar", TEAL, "4+", ["photos"], "/pets"),
    "safehaven": ("SafeHaven", "Rescue intake & placement", "Horses",
                  "Teal shield and cream heart", TEAL, "4+", [], "/rescue"),
    "ranchwatch": ("RanchWatch", "Gates, cameras & alerts", "Barn & Care",
                   "Gold eye and fence post", SLATE, "4+", ["notifications"], "/watch"),
    "barnkit": ("BarnKit", "Tack, tools & barn gear", "Tools",
                "Gold ruler and stopwatch", SLATE, "4+", [], "/kit"),
    "brandbook": ("BrandBook", "Brands, marks & inspections", "Horses",
                  "Cream iron mark and gold ring", TEAL, "4+", [], "/brands"),
    "showoffice": ("Free ShowOffice", "Flyer, draw, gate & payouts", "Business",
                   "Gold clipboard and trophy", SLATE, "13+", ["camera"], "/showoffice"),
    "runclock": ("Practice Clock", "Practice runs & split times", "Tools",
                 "Play triangle and timer ring", GOLD, "4+", [], "/clock"),
    "ridelog": ("Drill RideLog", "Training rides & drill notes", "Horses",
                "Cream stirrup and route arc", SLATE, "4+", ["location"], "/ride/drills"),
    "posttime": ("Fan PostTime", "Free race picks, no betting", "Events",
                 "Checkered flag and horse badge", GOLD, "18+", ["notifications"], "/racing/posttime"),
    "rideout": ("RideOut", "Trail rides & GPS tracks", "Horses",
                "Cream stirrup and route arc", TEAL, "4+", ["location"], "/trails"),
    "prodesk": ("ProDesk", "Vet, farrier, trainer desk", "Business",
                "Teal map pin and horseshoe", TEAL, "16+", [], "/pro"),
    "feed-tack-store": ("CounterTop", "Feed store till & my store", "Business",
                        "Gold feed sack and till", SLATE, "13+", ["camera", "location"], "/my-store"),
}
# Built-in account and settings screens, and internal plumbing: never listed in the store.
_HIDDEN = {
    "accounts-signin": ("My Account", "Sign-in, profile & parent view", "/account"),
    "safety": ("Family Safety", "Parent controls & minors", "/safety/family"),
    "trust-safety": ("Safety Center", "Privacy, blocks & reports", "/safety"),
    "plans-billing": ("Membership", "Plans, AI limits & billing", "/plans"),
    "admin-studio": ("Build Studio", "Asks, switches, proof & guards", "/admin"),
    "admin-support": ("Admin Studio", "Owner controls & support", "/admin"),
    "app-shell": ("App Shell", "Menu, dock & top bar", "/"),
    "core": ("Core", "Shared kernel", ""),
    "test-tooling": ("Test Tooling", "Automated tests & local stack", ""),
    "knowledge-vaults": ("Knowledge Vaults", "Rulebooks & private notebooks", "/knowledge"),
    "proactive-ai": ("Proactive AI", "DaySheet cards and greeting", "/ai/proactive"),
    "open-ag": ("Open Ag", "MCP tools & public chat API", "/knowledge/open-ag"),
    "ingestion": ("Ingestion", "Scrapers & 3-way match", "/admin/ingestion"),
}

# Back-end layers each module plugs a panel into (Kinnon's table, Dec 19, plus the apps that hold platform rules).
BACK_END: dict[str, list[str]] = {
    "admin-studio": ["platform"],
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
        "version": "0.0.0", "description": DESCRIPTION[app], "approval": APPROVAL[app],
        "parentCanEnableUnder13": app in PARENT_CAN_ENABLE_UNDER_13,
        "ageLockedSections": AGE_LOCKED_SECTIONS.get(app, []),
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
        if s["approval"] not in APPROVAL_VALUES:
            out.append(f"{app}: approval must be one of {APPROVAL_VALUES}")
        if s["ageRating"] not in ("4+", "9+", "13+", "16+", "18+"):
            out.append(f"{app}: ageRating must be an Apple tier")
        if s["parentCanEnableUnder13"] and s["ageRating"] != "13+":
            out.append(f"{app}: parent switch only applies to 13+ apps")
        if not s["hiddenFromStore"] and not s["universalPath"].startswith("/"):
            out.append(f"{app}: no universal path")
    return out


def approval_summary() -> str:
    counts = {v: sorted(a for a, s in STORE.items() if s["approval"] == v) for v in APPROVAL_VALUES}
    lines = [f"approval: {', '.join(f'{len(a)} {v}' for v, a in counts.items())} (nothing is final until approved)"]
    lines += [f"  {v}: {', '.join(a)}" for v, a in counts.items() if a and v != "placeholder"]
    return "\n".join(lines)

