"""One-line member-facing description per module (Apple 4.7.4 asks for one per mini-app). Placeholder wording,
like the names: Kinnon adjusts both once each app works (Dec 19)."""

DESCRIPTION: dict[str, str] = {
    "chat-ai": "Ask anything about horses and get answers from your own records and real results, with sources.",
    "social-feed": "Share posts and photos, join groups and follow horse people and pages.",
    "messages": "Private chats with your barn, friends and the people you do business with.",
    "my-horses": "Every horse's profile, pedigree, papers and ownership shares in one place.",
    "horse-health": "Coggins, shots, farrier visits, medicines and vet notes, with reminders.",
    "uploads-documents": "Snap or upload papers and files; the AI reads them and files them to the right horse.",
    "barn-manager": "Run the barn: stalls, chores, feed and team rounds across every location.",
    "today-reminders": "Your day at a glance: tasks, reminders, events and what is due soon.",
    "results-standings": "Run times, placings, standings and payouts from real event results.",
    "events-entries": "Find shows and events, enter, book stalls and plan show day.",
    "producer-office": "For producers: entries, draws, check-in, results and payouts.",
    "riding-training": "Log rides, set goals and keep coach notes for every horse.",
    "video-ai": "Time runs from video and get AI notes on gait and form.",
    "breeding-stallions": "Stallions, mares, foals, breeding records and futurity deadlines.",
    "directory-services": "Find and book vets, farriers, trainers and other horse pros near you.",
    "marketplace": "Buy and sell horses, tack, trailers and more.",
    "money": "Track horse expenses, bills and invoices, ready for tax time.",
    "learn": "Lessons, rulebooks and horse news from people who know.",
    "racing-fan": "Free race picks for fun and points. No real-money bets.",
    "tools": "Calculators, arena planner, timers and printable pages.",
    "travel-hauling": "Plan hauls with stops, stabling and weather on the way.",
    "cattle-stock": "Keep track of roping and ranch cattle, their use and rest days.",
    "invites-affiliates": "Invite friends to HorseGPT and see your rewards.",
    "corral": "Share posts, join groups and open live rooms.",
    "horsepages": "Find public horse, barn and ranch pages, including unclaimed ones.",
    "crm": "Everybody who follows or buys from your page, with notes, next steps and who said yes to messages.",
    "business-studio": "Offers people can save, answers for visitors, printed signs with a code, and your numbers.",
    "yallsify": "A public website for your ranch, built from your horses, sales, shows and news, with a contact form.",
    "clubs": "Run a youth or breed club: riders, meetings, dues, project books, service hours and camps.",
    "academy": "Short explainer videos for barn skills.",
    "safety": "Parent controls, minors safety, blocks and reports.",
    "app-store": "Find, add and pin HorseGPT apps to your home and social dock.",
    "accounts-signin": "Sign in, your profile, phone number and linked parent or child accounts.",
    "trust-safety": "Privacy, blocks, reports and control of your data.",
    "plans-billing": "Your plan, AI limits, storage and billing.",
    "admin-studio": "Build control: asks, switches, rules and guards.",
    "admin-support": "Owner and staff controls and member support.",
    "app-shell": "The menu, dock and top bar every app sits in.",
    "core": "Shared code every app uses.",
    "test-tooling": "Automated tests and local test setup.",
    "knowledge-vaults": "Cited rulebooks and private business notebooks.",
    "proactive-ai": "One-tap DaySheet cards from claimed graphs.",
    "open-ag": "Open Ag network tools and metered public chat.",
    "ingestion": "Continuous ingestion workers with Admin Studio kill switches.",
    "showoffice": "Free producer office for flyers, draws, gate check-in, timing, and payouts.",
    "runclock": "Time practice runs and splits on the phone.",
    "ridelog": "Log training rides and drills for every horse.",
    "posttime": "Free race picks for fun and points. No real-money bets.",
    "rideout": "Trail rides with a simple GPS track.",
    "prodesk": "The work day for vets, farriers and trainers: stops, visit notes, papers and what is on the truck.",
    "stablebook": "Every horse's profile, pedigree, papers and ownership shares in one place.",
    "papertrail": "Snap or upload papers and files; the reader files them to the right horse.",
    "vetvault": "Coggins, shots, farrier visits, medicines and vet notes, with reminders.",
    "barnboss": "Run the barn: stalls, chores, feed and team rounds across every location.",
    "stallionrow": "Stallions, mares, foals, breeding records and futurity deadlines.",
    "daysheet": "Your day at a glance: tasks, reminders, events and what is due soon.",
    "haulroute": "Plan hauls with stops, stabling and weather on the way.",
    "ranchsky": "Barn weather, heat and cold warnings, and horse-care tips.",
    "herdbook": "Keep track of ranch stock on the same animal graph as horses.",
    "acrebook": "See ranch, pasture and arena parcels on one map.",
    "hayfield": "Track hay lots from standing grass to stored bales.",
    "homestead": "Keep ranch house and home places on the graph.",
    "barnpets": "Barn dogs, cats and other companions on the same animal UUID.",
    "safehaven": "Rescue intake, holds and placement for horses that need a home.",
    "ranchwatch": "Gate, camera and ranch alerts in one list.",
    "barnkit": "Tack, tools and barn gear checked in and out.",
    "brandbook": "Brand marks, inspections and haul papers for branded stock.",
}

# 13+ apps a linked parent may turn on for an under-13 (settled minor rules: under-13 only with a parent linked;
# minors can follow and be followed; a linked parent sees messages; under-13 earnings go through the parent).
PARENT_CAN_ENABLE_UNDER_13 = {"social-feed", "messages", "invites-affiliates"}

# Parts of an app rated above the app itself, each behind its own age lock (Apple 4.7.5). Meet stays 18+.
AGE_LOCKED_SECTIONS: dict[str, list[dict]] = {
    "social-feed": [{"label": "Meet", "ageRating": "18+"}],
}

# Kinnon's check-off per app (Dec 19 04:24): nothing is final until he approves it. placeholder = stand-in name,
# pin and plan; semi_approved = he said yes to part of it (named below); approved = he checked the whole spec.
APPROVAL: dict[str, str] = {app: "placeholder" for app in DESCRIPTION}
APPROVAL["cattle-stock"] = "semi_approved"  # 22-row feature list approved Dec 19 03:06; name and pin still stand-ins
APPROVAL_VALUES = ("placeholder", "semi_approved", "approved")
