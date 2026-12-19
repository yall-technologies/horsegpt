"""Main types, their labels and the Google type weights (split from classify_types.py)."""

LABEL = {
    "vet": "Veterinarian",
    "farrier": "Farrier",
    "dentist": "Equine dentist",
    "bodywork": "Chiropractor, massage or bodywork",
    "trainer": "Trainer",
    "lessons": "Riding lessons or camp",
    "trail_rides": "Trail rides, rentals or carriage",
    "sales_auction": "Horse sale or auction",
    "boarding_barn": "Boarding barn",
    "breeder": "Breeder or stud farm",
    "feed_store": "Feed or farm store",
    "tack_store": "Tack or western store",
    "trailer_dealer": "Trailer dealer",
    "hauler": "Horse hauling",
    "venue": "Arena, venue or showground",
    "club": "Club or association",
    "rescue": "Rescue or sanctuary",
    "trail_park": "Trail, park or campground",
    "guest_ranch": "Guest ranch or lodging",
    "therapy_riding": "Therapeutic riding",
    "insurance": "Insurance",
    "photographer": "Photographer or video",
    "farm_ranch": "Horse farm or ranch (services not listed)",
    "non_horse": "Non-horse business",
    "other": "Other business",
    "unsure": "Unsure",
}

# Google types (lower case) -> (type, weight). First Google type gets the full weight, later ones 60%.
G = {}


def g(t, w, *names):
    for n in names:
        G[n] = (t, w)


g(
    "vet",
    4,
    "veterinarian",
    "veterinary care",
    "animal hospital",
    "emergency veterinarian service",
    "equine hospital",
    "veterinary pharmacy",
    "animal clinic",
)
g("farrier", 4, "horseshoe smith", "farrier", "blacksmith")
g("bodywork", 3, "massage therapist", "chiropractor", "animal therapist", "physical therapist", "acupuncturist")
g("trainer", 3.5, "horse trainer", "trainer", "training centre", "training center")
g(
    "lessons",
    3.5,
    "horseback riding center",
    "horse riding centre",
    "horse riding center",
    "horse riding school",
    "riding school",
    "children's camp",
    "summer camp",
    "camp",
    "summer camp organizer",
)
g(
    "trail_rides",
    3.5,
    "horseback riding service",
    "horse rental service",
    "horse riding",
    "horseback riding",
    "horse-riding service",
    "carriage ride service",
    "horse-drawn carriage service",
    "pony ride service",
    "tour operator",
    "hunting and fishing outfitter",
    "outfitter",
)
g("boarding_barn", 3.5, "horse boarding stable", "horse boarding", "stable")
g(
    "boarding_barn",
    1.5,
    "equestrian facility",
    "equestrian center",
    "equestrian centre",
    "outdoor equestrian facility",
    "horse riding field",
    "horsestable studfarm",
)
g("breeder", 3.5, "horse breeder", "stud farm", "breeder", "livestock breeder", "cattle farm")
g(
    "feed_store",
    3.5,
    "feed store",
    "animal feed store",
    "farm supply",
    "agricultural supply store",
    "hay supplier",
    "pet supply store",
    "garden center",
    "hardware store",
    "farm equipment supplier",
    "grain elevator",
)
g(
    "tack_store",
    3.5,
    "tack shop",
    "equestrian store",
    "saddlery",
    "western apparel store",
    "leather goods store",
    "boot store",
    "clothing store",
    "shoe store",
    "sporting goods store",
    "harness maker",
    "saddler",
)
g(
    "trailer_dealer",
    3.5,
    "trailer dealer",
    "horse trailer dealer",
    "trailer manufacturer",
    "trailer rental service",
    "rv dealer",
    "car dealer",
    "trailer repair shop",
)
g(
    "hauler",
    3.5,
    "horse transport supplier",
    "transportation service",
    "moving company",
    "trucking company",
    "livestock transport",
)
g(
    "venue",
    3.5,
    "rodeo",
    "event venue",
    "arena",
    "racetrack",
    "race course",
    "racecourse",
    "fairground",
    "fairgrounds",
    "stadium",
    "wedding venue",
    "banquet hall",
    "exhibition and trade centre",
    "convention center",
    "show ground",
    "sports complex",
    "polo club",
    "producer",
    "event planner",
    "event management company",
)
g("club", 3, "equestrian club", "sports club", "club", "4-h club", "social club", "riding club", "amateur sports team")
g(
    "club",
    2,
    "youth organization",
    "association or organization",
    "community",
    "non-profit organization",
    "nonprofit organization",
    "non-governmental organization",
    "charity",
    "charity organization",
    "foundation",
    "sports & recreation",
    "community group",
    "community organization",
)
g("sales_auction", 3.5, "livestock auction house", "auction house", "auctioneer")
g(
    "other",
    3.5,
    "kennel",
    "farmers market",
    "church",
    "baptist church",
    "restaurant",
    "bar",
    "tobacco shop",
    "power station",
    "gym/physical fitness center",
    "real estate agency",
    "real estate agent",
    "museum",
    "art gallery",
    "dog trainer",
    "pet groomer",
    "construction company",
    "contractor",
    "general contractor",
)
g("rescue", 4, "animal rescue service", "animal shelter", "animal protection organization", "wildlife refuge")
g(
    "trail_park",
    3.5,
    "park",
    "hiking area",
    "campground",
    "state park",
    "national park",
    "national forest",
    "recreation area",
    "rv park",
    "nature preserve",
    "trailhead",
    "city park",
    "county park",
)
g(
    "guest_ranch",
    3.5,
    "dude ranch",
    "bed & breakfast",
    "hotel",
    "lodging",
    "guest house",
    "resort hotel",
    "inn",
    "cabin rental agency",
    "vacation home rental agency",
    "motel",
    "cottage",
    "lodge",
)
g("therapy_riding", 3.5, "mental health service", "mental health clinic", "counselor", "psychotherapist", "therapists")
g("insurance", 4, "insurance agency", "insurance company", "insurance broker")
g(
    "photographer",
    4,
    "photographer",
    "photography service",
    "videographer",
    "video production service",
    "photography studio",
    "media",
)
g("farm_ranch", 1.0, "ranch", "farm", "horse farm", "hobby farm", "agricultural service", "livestock farm")
