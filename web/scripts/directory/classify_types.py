#!/usr/bin/env python3
"""Give every directory listing one main type + extra type tags (HorseGPT, 2026-12-16).

Reads listings.csv (export.sql), writes types.csv:
  listing_id, main_type, type_tags (| list), type_basis, type_score
Signals, strongest first: Google type list (first type counts most), the name, the description,
the shop's product list, the older service tags. When nothing clear points one way the listing is
"unsure" (never a guess). Plain script, no AI: same input -> same output.
"""

import csv
import re
import sys
import os
import json
import collections

csv.field_size_limit(10**9)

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

# Text rules: (type, regex). Name hits weigh 2.5, description hits 1.0, product list hits 1.5.
R = [
    (
        "vet",
        r"\b(vets?|veterinar\w*|animal hospital|equine hospital|equine clinic|equine medic\w*|(equine )?sports medicine|equine associates|equine (medical|health) (center|services)|equine practice|dvm|equine surgery|large animal (clinic|services?|practice))\b",
    ),
    ("farrier", r"\b(farrier\w*|horseshoe(r|rs|ing)|shoeing|hoof care|blacksmith\w*|barefoot trim\w*|hoof trim\w*)\b"),
    ("dentist", r"\b(equine dent\w*|horse dent\w*|dentistry|teeth floating)\b"),
    (
        "bodywork",
        r"\b(chiropract\w*|massage|bodywork|acupunct\w*|myofascial|equine rehab\w*|physiotherap\w*|equine sports therapy|kinesio\w*|red light)\b",
    ),
    (
        "therapy_riding",
        r"\b(equestrian therap\w*|emotional|disabilit\w*|mental health|trauma|veterans|at-risk|resilience|healing|equitherap\w*|therapy program|counsel\w*|psychotherap\w*|therapeutic (horseback )?riding|therapeutic|hippotherap\w*|equine[- ]assisted|equine therapy|equine[- ]facilitated|adaptive riding|healing (horses?|hooves|reins)|equine facilitated|horses? (for|and) (heroes|veterans|hope)|path intl|special needs riding)\b",
    ),
    (
        "trainer",
        r"\b(racing stables?|race horses|racehorses|training|trainers?|horsemanship|colt starting|starting colts|performance horses|reining horses|cutting horses|show horses|dressage|eventing|hunters?/jumpers?|jumpers?|barrel horses|reined cow|natural horsemanship|clinician)\b",
    ),
    (
        "lessons",
        r"\b(riding school|riding academy|lessons?|equitation|riding instruct\w*|horse camps?|riding camps?|summer camps?|pony club)\b",
    ),
    (
        "trail_rides",
        r"\b(trail rides?|horseback rid\w*|horse rentals?|guided rides?|carriage\w*|pony rides?|wagon rides?|hay rides?|sleigh rides?|pack trips?|outfitters?|beach rides?)\b",
    ),
    ("boarding_barn", r"\b(boarding|livery|horse hotel|layovers?|overnight stabling)\b"),
    (
        "breeder",
        r"\b(breed\w*|stud|stallions?|foal\w*|bloodstock|quarter horses|paints|arabians|morgans|friesians|warmbloods|appaloosas|mustangs|thoroughbreds|sport horses|horses for sale|mares)\b",
    ),
    (
        "feed_store",
        r"\b(shavings|bedding|supply|supplies|farm (and|&) garden|feed (and|&) seed|ag|mill|elevator|feeds?|hay|grain|farm (supply|store|center)|ranch supply|supplements?|equine nutrition|co-?op|cooperative|farm (and|&) home|rural king|wilco|runnings|bomgaars|atwoods|orscheln|murdoch'?s|north 40|big r|tractor supply|feed mill|agri-?(products|power|supply|center)|seed|pet (food|supply))\b",
    ),
    (
        "tack_store",
        r"\b(harness (shop|maker)|tack|saddlery|saddle (shop|maker|company)|saddles|western (wear|store|outfitters)|boot barn|cavender|equestrian (store|shop|outfitters)|horse supply|leather|boots)\b",
    ),
    ("trailer_dealer", r"\b(trailers?)\b"),
    (
        "other",
        r"\b(farm stand|fruit|u-?pick|pick your own|produce|orchards?|vegetables|eggs|farmers market|farm market|nursery|garden cent\w*|fishing|tackle shop|bait|lawn|landscap\w*|wealth|security|church|parking|saloon|pub|grill|cafe|bakery|salon|winery|vineyard|brewery|interiors?)\b",
    ),
    ("sales_auction", r"\b(horse sales?|auction\w*|sale company|production sale)\b"),
    ("hauler", r"\b(horse transport\w*|equine transport\w*|hauling|horse shipping|livestock transport\w*)\b"),
    (
        "venue",
        r"\b(arena|event cent(er|re)|expo|fairgrounds?|showgrounds?|show grounds|coliseum|race ?track|race ?course|downs|rodeo|park ?(and|&) ?arena|horse park|polo)\b",
    ),
    (
        "club",
        r"\b(club|association|assn|society|federation|4-?h|saddle club|riders|posse|council|league|alliance|chapter)\b",
    ),
    ("rescue", r"\b(rescue|sanctuary|adoption|retirement|retired (race)?horses|second chance|rehom\w*)\b"),
    (
        "trail_park",
        r"\b(horse trails?|state park|national forest|trail ?head|horse camp(ground)?|campground|equestrian camp|trail system|wilderness|recreation area)\b",
    ),
    (
        "guest_ranch",
        r"\b(vacations?|guest ranch|dude ranch|lodge|resort|b ?& ?b|bed and breakfast|cabins|vacation rental)\b",
    ),
    ("insurance", r"\b(insurance|insurers?|underwrit\w*)\b"),
    ("photographer", r"\b(photograph\w*|photos|videograph\w*|video production|equine media)\b"),
]
R = [(t, re.compile(p, re.I)) for t, p in R]

# Product list words (store evidence)
P = [
    (
        "tack_store",
        re.compile(
            r"\b(saddle|bridle|halter|bit|breeches|show shirt|boots?|spurs|girth|cinch|pad|bell boots|wraps|tack|jeans|hat|apparel|western)\b",
            re.I,
        ),
    ),
    (
        "feed_store",
        re.compile(
            r"\b(feed|hay|grain|pellets?|supplements?|dewormer|seed|fertili[sz]er|chicken|poultry|cattle feed|pet food|bedding|shavings)\b",
            re.I,
        ),
    ),
    ("trailer_dealer", re.compile(r"\b(trailer|gooseneck|bumper pull|living quarters)\b", re.I)),
]

# Old service tags -> type (small weight; they came from the same words)
S = {
    "Veterinary": "vet",
    "Farrier": "farrier",
    "Dentist": "dentist",
    "Chiropractic and bodywork": "bodywork",
    "Training": "trainer",
    "Lessons": "lessons",
    "Boarding": "boarding_barn",
    "Breeding": "breeder",
    "Feed": "feed_store",
    "Tack": "tack_store",
    "Saddle maker": "tack_store",
    "Trailers": "trailer_dealer",
    "Hauling": "hauler",
    "Arena or venue": "venue",
    "Rescue": "rescue",
    "Insurance": "insurance",
    "Photography": "photographer",
}

SPAM = re.compile(r"\b(slot|casino|togel|gacor|judi|poker|betting|jackpot)\b", re.I)
FARMNAME = re.compile(r"\b(farms?|ranch\w*|acres|equestrian|homestead|meadows?|hollow|stables?)\b", re.I)
HORSE = re.compile(
    r"\b(horses?|horseback|horsemanship|equine|equestrian|riding|stables?|ranch|tack|saddle\w*|farrier|rodeo|pony|ponies|barrel|roping|reining|dressage|hunter|jumper|polo|foal|stallion|mare|hoof|carriage|bridle)\b",
    re.I,
)

GENERIC_BARN = re.compile(r"\b(stables?|barn|equestrian cent(er|re))\b", re.I)
DESC_W = {"therapy_riding": 1.75, "rescue": 1.75, "vet": 1.75, "farrier": 1.75, "other": 2.5}
LOWER_SRC = {"feed_store": 1.0, "stud_farm": 2.5, "trainer": 2.5, "farrier": 3.0, "trailer_dealer": 2.5}

PARKED = re.compile(
    r"(domain (is )?for sale|buy this domain|this domain|parked free|account suspended|coming soon|under construction|page not found|404)",
    re.I,
)

# Google first types that are plainly not a horse business (hotel, trucking, caterer...). Only used when nothing but the name says "horse".
HARD_NON_HORSE_G = re.compile(
    r"\b(hotel|resort|motel|inn|bed (and|&) breakfast|vacation|holiday|cottage|cabin rental|restaurant|bar|pub|brewery|brewpub|winery|distillery|caterer|catering|bartending|food truck|metal|welding|welder|fabricat\w*|machine shop|steel|auto|car (repair|wash)|body shop|freight|logistics|courier|plumb\w*|electric\w*|roofing|construction|contractor|real estate|apartment|storage|salon|spa|church|law firm|attorney|bank|gym|fitness|tattoo|golf|casino|pizza|cafe|coffee|bakery|grocery|liquor|wedding|banquet|night ?club|hardware|lumber|landscap\w*|tree service|excavat\w*|septic|towing|motorcycle|boat|marine|software|marketing|media|printing|sign shop)\b",
    re.I,
)
# Google types we map to a horse type that are also common for non-horse firms (a trucking company is a horse hauler only if something besides the name says horse).
AMBIG_G = {
    "trucking company",
    "transportation service",
    "moving company",
    "car dealer",
    "rv dealer",
    "tour operator",
    "trailer rental service",
    "trailer repair shop",
}
# Non-horse words in a name ("Iron Horse Resort", "Dark Horse Metal Works", "Black Horse Cape Airbnb")
NONHORSE_NAME = re.compile(
    r"\b(resort|hotel|motel|inn|airbnb|vrbo|cottage|cabins?|tavern|saloon|pub|grill|bbq|pizza|cafe|brewing|brewery|winery|distillery|catering|caterers?|transport|trucking|freight|logistics|metal|metals|welding|fabrication|works|construction|roofing|plumbing|electric|auto|motors|motorcycles?|cycles|tattoo|press|media|software|capital|ventures|realty|apartments?|storage|mobile bar|bartending|events? rental)\b",
    re.I,
)
HORSE_TRADE_IN_NAME = re.compile(
    r"\bhorses? (transport\w*|haul\w*|trailers?|ship\w*|motel|hotel|inn|resort|lodg\w*|camp\w*|cabins?|works?)\b", re.I
)
# Words in a name that only a horse business uses; these names are never "horse only in the name"
STRONG_HORSE_NAME = re.compile(
    r"\b(equine|equestrian|saddle\w*|tack|farrier|horseshoe\w*|quarter horses?|sport ?horses?|performance horses?|barrel horses?|miniature horses?|paint horses?|horsemanship|boarding|horse farms?|ranch supply|feed|barrels?|percherons?|thoroughbreds?|appaloosas?|arabians?|morgans?|dressage|reining|cutting|roping|hunters?|jumpers?|eventing|foals?|stallions?|stud)\b",
    re.I,
)
# "Iron Horse", "Crazy Horse", "Dark Horse": a horse word used as a brand, not about horses
HORSE_IDIOM = re.compile(
    r"\b(iron|crazy|dark|black|white|red|steel|trojan|pale|war|sea|rocking|hobby|mad|lone|copper|silver|blue|flying|galloping|stalking|charging|high)\s+horses?\b",
    re.I,
)
ASSOC_NAME = re.compile(r"\b(association|assn|society|federation|alliance|registry|council|league)\b", re.I)


def site_parts(row):
    """(title + meta description, visible home page text) or ("", "") when there is no usable page."""
    if row.get("site_status") != "ok":
        return "", ""
    head = ((row.get("site_title") or "") + " . " + (row.get("site_meta") or "")).strip(" .")
    body = row.get("site_text") or ""
    if SPAM.search(head + " " + body[:1500]) or PARKED.search(head) or len(body) < 80:
        return "", ""
    return head, body


def horse_text(*parts):
    return bool(HORSE.search(" ".join(p if isinstance(p, str) else " ".join(p) for p in parts)))


J_HORSE = re.compile(
    r"\b(horses?|horseback|horsemanship|equine|equestrian|riding|stables?|tack|saddle\w*|farrier|rodeo|pony|ponies|barrel rac\w*|roping|reining|dressage|polo|foals?|stallions?|mares?|hoof|carriage|boarding|trail rides?|sleigh|wagon rides?|hay ?rides?|hippotherap\w*|racing|race ?track|racecourse|downs|jockey\w*|thoroughbreds?|quarter horses?)\b",
    re.I,
)
J_GTYPE = re.compile(
    r"^(hotel|resort hotel|hotel resort|motel|casino|casino hotel|wedding .*|weigh station|live music venue|music.*|.*entertainment.*|veterans.*|cattle farm|farming and cattle raising|beef .*)$"
)
J_VETS = re.compile(
    r"\b(marine corps league|american legion|vfw|veterans of foreign wars|amvets|disabled american veterans)\b", re.I
)
J_BEEF = re.compile(r"\b(beef|angus|hereford|wagyu|brangus|cow-calf|feeder cattle|stocker cattle)\b", re.I)


def rule_j(row, name, desc, head, g_first, main):
    """Basis text when a non-horse listing should be 'other' (registry 20261216j), else None."""
    gt = (row.get("type_label") or g_first or "").strip().lower()
    meta = row.get("site_meta") or ""
    title = row.get("site_title") or ""
    txt = HORSE_IDIOM.sub(" ", name) + " " + desc[:400] + " " + meta
    if not re.search(r"music|entertainment", gt):
        txt += " " + title
    if J_HORSE.search(txt):
        return None
    if re.match(r"^(hotel|resort hotel|hotel resort|motel)$", gt) and re.search(r"\b(ranch\w*|dude)\b", name, re.I):
        return None
    if J_GTYPE.match(gt):
        return "google:" + gt + " (no horse words)"
    if J_VETS.search(name):
        return "veterans group (no horse words)"
    if main in ("farm_ranch", "breeder", "guest_ranch", "lessons", "rescue", "unsure") and J_BEEF.search(
        desc + " " + title + " " + meta
    ):
        return "beef or cattle farm (no horse words)"
    return None


# Riding disciplines (clean list; services and business types live elsewhere now)
DISC = [
    ("Barrel racing", r"\b(barrel (rac\w*|horses?|futurit\w*|prospects?)|barrels|barrel racer)\b"),
    ("Pole bending", r"\bpole bending\b"),
    (
        "Roping",
        r"\b(team roping|tie[- ]down (roping|ropers?|calf)|calf roping|breakaway|rop(ing|er|ers)|heading and heeling|heel(ing|er) horses?|head(ing|er) horses?)\b",
    ),
    ("Reining", r"\b(reining|reiners?|nrha)\b"),
    ("Cutting", r"\b(cutting (horses?|horse training|futurity)|ncha|cutters)\b"),
    ("Reined cow horse", r"\b(reined cow horse|working cow horse|cow horse|nrcha|boxing)\b"),
    (
        "Ranch riding and versatility",
        r"\b(ranch (riding|versatility|sorting)|ranch horse (versatility|shows?|association|competition)|versatility ranch|ranch trail)\b",
    ),
    ("Team penning and sorting", r"\b(team penning|ranch sorting|cattle sorting|penning)\b"),
    ("Western pleasure", r"\bwestern pleasure\b"),
    ("Halter", r"\bhalter (horses?|class\w*|champion\w*)\b"),
    ("Dressage", r"\b(dressage)\b"),
    ("Western dressage", r"\bwestern dressage\b"),
    (
        "Hunter/jumper",
        r"\b(hunters?/jumpers?|hunter jumper|show jumping|jumpers?|hunters? (ring|division|horses?)|equitation)\b",
    ),
    ("Eventing", r"\b(eventing|three[- ]day event|cross[- ]country|horse trials)\b"),
    ("Saddle seat", r"\b(saddle seat|saddlebreds?|morgan show)\b"),
    (
        "Racing",
        r"\b(thoroughbred racing|horse racing|racehorses?|race horses?|racing stables?|pinhooking|quarter horse racing|race ?track)\b",
    ),
    ("Harness racing", r"\b(harness racing|standardbreds?|trotters?|pacers)\b"),
    ("Polo", r"(?<!water )\bpolo\b(?! (road|rd|drive|dr|ralph|shirts?|grounds? (road|rd)))"),
    ("Driving", r"\b(combined driving|carriage driving|pleasure driving|driving horses?)\b"),
    ("Endurance and trail competition", r"\b(endurance|competitive trail|ride and tie)\b"),
    ("Trail riding", r"\b(trail ?rides?|trail riding|guided rides?)\b"),
    (
        "Gaited horses",
        r"\b(gaited|tennessee walk\w*|paso finos?|rocky mountain horses?|fox trotters?|racking horses?|icelandic)\b",
    ),
    ("Vaulting", r"\bvaulting\b"),
    ("Mounted shooting", r"\bmounted shooting\b"),
    (
        "Rodeo",
        r"\b(rodeo(?! (diner|drive|dr|road|rd|cafe|restaurant|grill))|bull riding|bronc|steer wrestling|bulldogging|goat tying)\b",
    ),
    ("Gymkhana and speed events", r"\b(gymkhana|speed events?|o-mok-see)\b"),
    (
        "Liberty and horsemanship",
        r"\b(natural horsemanship|liberty work|liberty training|colt starting|starting colts)\b",
    ),
    ("Therapeutic riding", r"\b(therapeutic riding|hippotherap\w*|adaptive riding)\b"),
]
DISC = [(d, re.compile(p, re.I)) for d, p in DISC]

# Services offered (same names as the directory's service tags, plus new ones)
SERV = [
    ("Boarding", r"\b(boarding|board your horse|full care|stall board|pasture board|self[- ]care board)\b"),
    ("Pasture board", r"\bpasture board\w*\b"),
    ("Retirement board", r"\b(retirement board\w*|retired horses?)\b"),
    ("Layover stabling", r"\b(layovers?|overnight stabling|horse hotel|overnight stalls?)\b"),
    ("Lessons", r"\b(riding lessons?|lessons|riding instruction|lesson program)\b"),
    ("Training", r"\b(horse training|training program|in training|colt starting|tune[- ]ups?|training board)\b"),
    ("Clinics", r"\b(clinics?|clinician)\b"),
    ("Camps", r"\b(horse camps?|riding camps?|summer camps?|day camps?)\b"),
    ("Leasing", r"\b(lease|leasing)\b"),
    ("Breeding", r"\b(breeding|stallion service|stud fee|stands? at stud|frozen semen|cooled semen|mare care)\b"),
    ("Foaling", r"\bfoal(ing| out| care)\b"),
    (
        "Horses for sale",
        r"\b(horses? for sale|sale horses|ponies for sale|prospects for sale|(mares?|geldings?|stallions?|foals?|yearlings?) for sale)\b",
    ),
    ("Trail rides", r"\b(trail rides?|guided rides?|horseback rides?|pony rides?)\b"),
    ("Arena rental", r"\b(arena rental|rent (the|our) arena|haul[- ]in)\b"),
    ("Indoor arena", r"\bindoor arena\b"),
    ("Events and shows", r"\b(horse shows?|shows? schedule|events calendar|jackpots?|futurit\w*|rodeos?)\b"),
    ("Veterinary", r"\b(veterinar\w*|vet services|lameness|equine medicine|surgery)\b"),
    ("Reproduction vet", r"\b(reproduction|embryo transfer|artificial insemination|ai services)\b"),
    ("Emergency vet", r"\b(24/7 emergency|emergency (care|service|calls)|after[- ]hours)\b"),
    ("Rehab and layup", r"\b(rehab\w*|layup|lay[- ]up|recovery care)\b"),
    ("Farrier", r"\b(farrier|horseshoeing|corrective shoeing|trimming)\b"),
    ("Dentist", r"\b(equine dent\w*|teeth floating|dentistry)\b"),
    ("Chiropractic and bodywork", r"\b(chiropract\w*|massage|bodywork|acupuncture|pemf)\b"),
    ("Hauling", r"\b(horse transport\w*|hauling|shipping horses)\b"),
    ("Feed", r"\b(feed|hay|grain|supplements?)\b"),
    ("Tack", r"\b(tack|saddles?|bridles?|western wear)\b"),
    ("Saddle maker", r"\b(custom saddles?|saddle maker|saddlemaker)\b"),
    ("Trailers", r"\b(horse trailers?|living quarters)\b"),
    ("Photography", r"\b(equine photograph\w*|horse photograph\w*)\b"),
    ("Insurance", r"\b(equine insurance|horse insurance|mortality insurance)\b"),
    ("Therapeutic riding", r"\b(therapeutic riding|hippotherap\w*|equine[- ]assisted)\b"),
    ("Rescue", r"\b(rescue|adopt(ion|able)|sanctuary)\b"),
    ("Lodging", r"\b(cabins?|lodging|guest ranch|bed and breakfast|rv sites?|camping)\b"),
]
SERV = [(d, re.compile(p, re.I)) for d, p in SERV]
# Words a barn's page uses in passing ("we feed hay", "vet on call"): from page text they count only for these types
BODY_ONLY_FOR = {
    "Feed": {"feed_store"},
    "Tack": {"tack_store"},
    "Veterinary": {"vet"},
    "Emergency vet": {"vet"},
    "Reproduction vet": {"vet", "breeder"},
    "Farrier": {"farrier"},
    "Dentist": {"dentist", "vet"},
    "Rescue": {"rescue"},
    "Events and shows": {"venue", "club", "sales_auction"},
    "Trailers": {"trailer_dealer"},
    "Hauling": {"hauler"},
    "Insurance": {"insurance"},
    "Photography": {"photographer"},
    "Lodging": {"guest_ranch", "trail_park"},
    "Horses for sale": {"breeder", "trainer", "sales_auction"},
}
# Breeds (mainly for breeders and trainers: "Quarter Horses", "Friesians"...). Same 2-mentions rule for page text.
BREEDS = [
    ("Quarter Horse", r"\b(quarter horses?|aqha)\b"),
    ("Paint Horse", r"\b(paint horses?|apha)\b"),
    ("Appaloosa", r"\b(appaloosas?|aphc)\b"),
    ("Arabian", r"\b(arabians?|half[- ]arabians?|straight egyptian)\b"),
    ("Thoroughbred", r"\b(thoroughbreds?|ottbs?)\b"),
    ("Morgan", r"\bmorgan (horses?|show|farm|breed\w*)\b"),
    ("Tennessee Walking Horse", r"\b(tennessee walk\w*|walking horses?)\b"),
    ("Missouri Fox Trotter", r"\b(fox ?trotters?)\b"),
    ("Paso Fino", r"\b(paso finos?|peruvian pasos?)\b"),
    ("Rocky Mountain Horse", r"\b(rocky mountain horses?|kentucky mountain)\b"),
    ("Saddlebred", r"\b(saddlebreds?)\b"),
    ("Standardbred", r"\b(standardbreds?)\b"),
    ("Friesian", r"\b(friesians?)\b"),
    ("Andalusian and Lusitano", r"\b(andalusians?|lusitanos?|pre horses?|iberian horses?)\b"),
    (
        "Warmblood",
        r"\b(warmbloods?|hanoverians?|oldenburgs?|kwpn|dutch warmbloods?|holsteiners?|trakehners?|westphalians?|swedish warmbloods?|sport horses?)\b",
    ),
    (
        "Draft horse",
        r"\b(draft horses?|draught horses?|percherons?|belgians?|brabants?|clydesdales?|shires?|suffolk punch)\b",
    ),
    ("Gypsy Vanner", r"\b(gypsy vanners?|gypsy horses?|gypsy cobs?|vanners?)\b"),
    ("Haflinger", r"\b(haflingers?)\b"),
    ("Icelandic", r"\b(icelandics?|icelandic horses?)\b"),
    ("Mustang", r"\b(mustangs?|blm horses?|wild horse (adoptions?|rescue|sanctuary|training|gentling))\b"),
    ("Miniature horse", r"\b(miniature horses?|mini horses?|minis)\b"),
    (
        "Ponies",
        r"\b(welsh (ponies|pony|cobs?)|connemaras?|shetlands?|dales ponies|dales pony|pony of the americas|chincoteague)\b",
    ),
    ("Mules and donkeys", r"\b(mules?|donkeys?|burros?)\b"),
    ("Akhal-Teke", r"\b(akhal[- ]tekes?)\b"),
    ("Curly horse", r"\b(curly horses?|bashkir)\b"),
]
BREEDS = [(d, re.compile(p, re.I)) for d, p in BREEDS]
# Services the main type itself says the business offers (skipped when the type was only a weak guess)
TYPE_SERVICE = {
    "trainer": "Training",
    "lessons": "Lessons",
    "breeder": "Breeding",
    "boarding_barn": "Boarding",
    "trail_rides": "Trail rides",
    "therapy_riding": "Therapeutic riding",
    "guest_ranch": "Lodging",
}

NO_DISC_TYPES = {
    "non_horse",
    "other",
    "feed_store",
    "tack_store",
    "trailer_dealer",
    "insurance",
    "photographer",
    "vet",
    "farrier",
    "dentist",
}


def disciplines_and_services(row, main, basis=""):
    """Disciplines (riding), services and breeds from name, description and website. Body text needs 2 mentions."""
    if main in ("non_horse", "other"):
        return [], [], []
    name = row["name"] or ""
    desc = row["description"] or ""
    if SPAM.search(desc):
        desc = ""
    head, body = site_parts(row)
    strong = " . ".join([name, desc, head, row.get("google_types") or ""])
    disc = []
    if main not in NO_DISC_TYPES:
        for d, rx in DISC:
            if rx.search(strong) or (body and len(rx.findall(body)) >= 2):
                disc.append(d)
        if (
            "Western dressage" in disc
            and "Dressage" in disc
            and not re.search(r"(?<!western )dressage", strong + " " + body, re.I)
        ):
            disc.remove("Dressage")
    serv = []
    for d, rx in SERV:
        body_ok = d not in BODY_ONLY_FOR or main in BODY_ONLY_FOR[d]
        if rx.search(name + " . " + desc + " . " + head) or (body_ok and body and len(rx.findall(body)) >= 2):
            serv.append(d)
    if main in TYPE_SERVICE and not basis.startswith("weak:") and TYPE_SERVICE[main] not in serv:
        serv.append(TYPE_SERVICE[main])
    breeds = []
    if main not in NO_DISC_TYPES:
        for d, rx in BREEDS:
            if rx.search(strong) or (body and len(rx.findall(body)) >= 2):
                breeds.append(d)
    return disc[:8], serv[:12], breeds[:6]


def classify(row):
    sc = collections.defaultdict(float)
    why = collections.defaultdict(list)
    gtypes = [
        x.strip().lower().replace("_", " ") for x in (row["google_types"] or row["type_label"]).split(",") if x.strip()
    ]
    if not gtypes and row["type_label"]:
        gtypes = [row["type_label"].lower()]
    raw_first = (row["google_types"] or "").split(",")[0].strip()
    for i, gt in enumerate(gtypes[:6]):
        if gt in G:
            t, w = G[gt]
            w = w if i == 0 else w * 0.6
            if i == 0 and raw_first in LOWER_SRC:
                w = LOWER_SRC[raw_first]  # older source list, less exact than Google
            sc[t] += w
            why[t].append(f"google:{gt}")
    name = row["name"] or ""
    desc = row["description"] or ""
    if SPAM.search(desc):
        desc = ""
    unknown_g = " ".join(gt for gt in gtypes[:6] if gt not in G)
    g_first = gtypes[0] if gtypes else ""
    g_non_horse = (
        bool(g_first)
        and g_first not in G
        and not HORSE.search(" ".join(gtypes))
        and not any(gt in G for gt in gtypes[:6])
    )
    if GENERIC_BARN.search(name):
        sc["boarding_barn"] += 0.5 if g_non_horse else 1.5
        why["boarding_barn"].append("name (stable/barn)")
    if desc and GENERIC_BARN.search(desc):
        sc["boarding_barn"] += 0.5
        why["boarding_barn"].append("description (stable/barn)")
    for t, rx in R:
        if rx.search(name):
            sc[t] += 3.0
            why[t].append("name")
        if desc and rx.search(desc):
            sc[t] += DESC_W.get(t, 1.25)
            why[t].append("description")
        if unknown_g and rx.search(unknown_g):
            sc[t] += 2.0
            why[t].append("google words")
    head, body = site_parts(row)
    for t, rx in R:
        if head and rx.search(head):
            sc[t] += 1.25
            why[t].append("website title")
        if body and len(rx.findall(body)) >= 2:
            sc[t] += 1.0
            why[t].append("website text")
    nprod = int(row["n_products"] or 0)
    if nprod >= 3:
        cats = row["product_cats"] or ""
        for t, rx in P:
            hits = len(rx.findall(cats))
            if hits >= 2:
                sc[t] += 1.5 + min(1.5, hits / 10)
                why[t].append(f"products:{nprod}")
    for s in (row["services"] or "").split("|"):
        if s == "Feed" and raw_first == "feed_store":
            continue  # that tag was copied from the same loose source label
        if s in S:
            sc[S[s]] += 0.5
            why[S[s]].append("service tag")

    # Conflicts that words alone get wrong
    if "therapy_riding" in sc and sc.get("bodywork"):
        sc["bodywork"] -= 1.0
    if (
        sc.get("tack_store", 0)
        and sc.get("trailer_dealer", 0)
        and re.search(r"\btrailers?\b", name, re.I)
        and not re.search(r"\btack\b", name, re.I)
    ):
        sc["tack_store"] -= 1.0
    riding_stable = re.search(r"\briding stables?\b", name, re.I)
    if (
        sc.get("boarding_barn", 0) > 0
        and re.search(r"\b(stables?)\b", name, re.I)
        and sc.get("trail_rides", 0) >= (2.0 if riding_stable else 3.5)
    ):
        sc["boarding_barn"] -= (
            3.0 if riding_stable else 1.0
        )  # "X Stables" that Google calls a riding service = trail rides (a "Riding Stables" name counts more)
    if (
        re.search(r"\b(vet|veterinar\w*)\b", name, re.I)
        and sc.get("vet", 0) < 2.5
        and re.search(r"\b(supply|supplies)\b", name, re.I)
    ):
        sc["vet"] = 0
        sc["feed_store"] += 2  # "Vet supply" is a store

    non_horse_list = row["listing_group"] == "non_equine"
    horse_words = bool(HORSE.search(name + " " + desc[:400] + " " + " ".join(gtypes) + " " + head))
    horse_beyond_name = (
        bool(HORSE.search(desc[:400] + " " + " ".join(gtypes) + " " + head)) or len(HORSE.findall(body or "")) >= 3
    )
    name_only_horse = (
        horse_words
        and not horse_beyond_name
        and (HORSE_IDIOM.search(name) or not HORSE_TRADE_IN_NAME.search(name))
        and not STRONG_HORSE_NAME.search(name)
    )
    name_horse_hits = {m.lower() for m in HORSE.findall(name)}
    idiom_only = bool(name_horse_hits) and name_horse_hits <= {
        "horse",
        "horses",
    }  # "Iron Horse", "Crazy Horse", "Dark Horse"
    plainly_not_horse = name_only_horse and (
        (bool(g_first) and g_first not in G and bool(HARD_NON_HORSE_G.search(g_first)))
        or (g_first in AMBIG_G and bool(NONHORSE_NAME.search(name)))
        or (idiom_only and bool(NONHORSE_NAME.search(name)))
    )
    # An association is a club, even when Google calls it a breeder
    if ASSOC_NAME.search(name) and sc.get("club", 0) > 0 and not re.search(r"\bco-?op\w*|cooperative\b", name, re.I):
        sc["club"] += 3.0
        why["club"].append("name (association)")
    # "Training & sales" in the name: trainer beats breeder
    if (
        re.search(r"\btraining\b", name, re.I)
        and sc.get("trainer", 0) > 0
        and sc.get("breeder", 0) >= sc.get("trainer", 0)
    ):
        sc["trainer"] = sc["breeder"] + 0.7
        why["trainer"].append("name (training)")

    ranked = sorted(((v, t) for t, v in sc.items() if v > 0 and t != "farm_ranch"), reverse=True)
    order = [
        "vet",
        "farrier",
        "dentist",
        "therapy_riding",
        "rescue",
        "bodywork",
        "hauler",
        "trailer_dealer",
        "insurance",
        "photographer",
        "feed_store",
        "tack_store",
        "sales_auction",
        "breeder",
        "trainer",
        "lessons",
        "trail_rides",
        "guest_ranch",
        "venue",
        "trail_park",
        "club",
        "boarding_barn",
    ]

    def pick():
        tied = [t for v, t in ranked if ranked[0][0] - v < 0.6]
        named = [t for t in tied if "name" in why[t]]  # what the business calls itself wins a close call
        pool = named or tied
        return min(pool, key=lambda t: order.index(t) if t in order else 99), len(tied) > 1

    if non_horse_list and not horse_words:
        main, basis, top = "non_horse", "from the non-horse contact list", 9.0
    elif plainly_not_horse:
        main, top, basis = "other", 0.0, ("google:" + g_first + ", " if g_first else "") + "horse only in the name"
    elif g_non_horse and not horse_words:
        main, top, basis = "other", 0.0, "google:" + g_first + " (no horse words)"
    elif ranked and ranked[0][0] >= 2.0:
        main, close = pick()
        top = sc[main]
        basis = ("close call: " if close else "") + ", ".join(dict.fromkeys(why[main]))
    elif ranked and ranked[0][0] >= 1.5:
        main, close = pick()
        top = sc[main]
        basis = "weak: " + ", ".join(dict.fromkeys(why[main]))
    elif non_horse_list:
        main, basis, top = "non_horse", "from the non-horse contact list", 9.0
    elif g_non_horse:
        main, top, basis = "other", 0.0, "google:" + g_first
    elif raw_first == "feed_store" and not horse_words:
        main, top, basis = "other", 0.0, "farm or market from a loose store list, no horse words"
    elif sc.get("farm_ranch", 0) >= 1.0 or FARMNAME.search(name):
        main, top, basis = (
            "farm_ranch",
            sc.get("farm_ranch", 0.0),
            ", ".join(why["farm_ranch"]) or "name says farm or ranch",
        )
    elif gtypes and not horse_words:
        main, top, basis = "other", 0.0, "google:" + gtypes[0]
    else:
        main, basis, top = "unsure", "no clear sign", ranked[0][0] if ranked else 0.0

    # 20261216j: hotels, casinos, wedding venues, music acts, weigh stations, veterans groups and beef/cattle farms
    # with no horse words -> other (same rule as registry 20261216j). No livestock type exists; none is added.
    if main not in ("other", "non_horse"):
        j_basis = rule_j(row, name, desc, head, g_first, main)
        if j_basis:
            main, top, basis = "other", 0.0, j_basis
    tags = [t for v, t in ranked if t != main and v >= 2.5][:4]
    return main, tags, basis[:200], round(top, 2)


SITE = {}


def main():
    src, out = sys.argv[1], sys.argv[2]
    if len(sys.argv) > 3 and os.path.exists(sys.argv[3]):  # sitetext.jsonl from fetch_site_text.py
        for line in open(sys.argv[3]):
            try:
                j = json.loads(line)
                SITE[j["listing_id"]] = j
            except Exception:
                pass
    n = collections.Counter()
    with open(src, newline="") as f, open(out, "w", newline="") as o:
        w = csv.writer(o)
        w.writerow(
            [
                "listing_id",
                "main_type",
                "type_tags",
                "type_basis",
                "type_score",
                "disciplines",
                "services_found",
                "site_status",
                "breeds",
            ]
        )
        nd = ns = nb = 0
        for row in csv.DictReader(f):
            site = SITE.get(row["listing_id"])
            if site:
                row.update(
                    site_status=site.get("status"),
                    site_title=site.get("title"),
                    site_meta=site.get("meta"),
                    site_text=site.get("text"),
                )
            m, tags, basis, top = classify(row)
            disc, serv, breeds = disciplines_and_services(row, m, basis)
            nd += bool(disc)
            ns += bool(serv)
            nb += bool(breeds)
            n[m] += 1
            arr = lambda xs: "{" + ",".join('"' + x.replace('"', "") + '"' for x in xs) + "}"
            w.writerow(
                [
                    row["listing_id"],
                    m,
                    "{" + ",".join(tags) + "}",
                    basis,
                    top,
                    arr(disc),
                    arr(serv),
                    row.get("site_status") or "",
                    arr(breeds),
                ]
            )
    for t, c in n.most_common():
        print(f"{c:7d}  {t}  ({LABEL[t]})")
    print(
        sum(n.values()),
        "total;",
        nd,
        "with a discipline;",
        ns,
        "with services;",
        nb,
        "with a breed;",
        len(SITE),
        "website rows read",
    )


if __name__ == "__main__":
    main()
