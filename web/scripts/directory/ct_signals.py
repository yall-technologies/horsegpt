"""Text rules and the name/site signals the classifier reads (split from classify_types.py)."""

import re

# Text rules: (type, regex). Name hits weigh 2.5, description hits 1.0, product list hits 1.5.
R = [
    (
        "vet",
        (
            r"\b(vets?|veterinar\w*|animal hospital|equine hospital|equine clinic|equine medic\w*|"
            r"(equine )?sports medicine|equine associates|equine (medical|health) (center|services)|"
            r"equine practice|dvm|equine surgery|large animal (clinic|services?|practice))\b"
        ),
    ),
    ("farrier", r"\b(farrier\w*|horseshoe(r|rs|ing)|shoeing|hoof care|blacksmith\w*|barefoot trim\w*|hoof trim\w*)\b"),
    ("dentist", r"\b(equine dent\w*|horse dent\w*|dentistry|teeth floating)\b"),
    (
        "bodywork",
        (
            r"\b(chiropract\w*|massage|bodywork|acupunct\w*|myofascial|equine rehab\w*|physiotherap\w*|"
            r"equine sports therapy|kinesio\w*|red light)\b"
        ),
    ),
    (
        "therapy_riding",
        (
            r"\b(equestrian therap\w*|emotional|disabilit\w*|mental health|trauma|veterans|at-risk|resilience|"
            r"healing|equitherap\w*|therapy program|counsel\w*|psychotherap\w*|"
            r"therapeutic (horseback )?riding|therapeutic|hippotherap\w*|equine[- ]assisted|equine therapy|"
            r"equine[- ]facilitated|adaptive riding|healing (horses?|hooves|reins)|equine facilitated|"
            r"horses? (for|and) (heroes|veterans|hope)|path intl|special needs riding)\b"
        ),
    ),
    (
        "trainer",
        (
            r"\b(racing stables?|race horses|racehorses|training|trainers?|horsemanship|colt starting|"
            r"starting colts|performance horses|reining horses|cutting horses|show horses|dressage|eventing|"
            r"hunters?/jumpers?|jumpers?|barrel horses|reined cow|natural horsemanship|clinician)\b"
        ),
    ),
    (
        "lessons",
        (
            r"\b(riding school|riding academy|lessons?|equitation|riding instruct\w*|horse camps?|"
            r"riding camps?|summer camps?|pony club)\b"
        ),
    ),
    (
        "trail_rides",
        (
            r"\b(trail rides?|horseback rid\w*|horse rentals?|guided rides?|carriage\w*|pony rides?|"
            r"wagon rides?|hay rides?|sleigh rides?|pack trips?|outfitters?|beach rides?)\b"
        ),
    ),
    ("boarding_barn", r"\b(boarding|livery|horse hotel|layovers?|overnight stabling)\b"),
    (
        "breeder",
        (
            r"\b(breed\w*|stud|stallions?|foal\w*|bloodstock|quarter horses|paints|arabians|morgans|friesians|"
            r"warmbloods|appaloosas|mustangs|thoroughbreds|sport horses|horses for sale|mares)\b"
        ),
    ),
    (
        "feed_store",
        (
            r"\b(shavings|bedding|supply|supplies|farm (and|&) garden|feed (and|&) seed|ag|mill|elevator|"
            r"feeds?|hay|grain|farm (supply|store|center)|ranch supply|supplements?|equine nutrition|co-?op|"
            r"cooperative|farm (and|&) home|rural king|wilco|runnings|bomgaars|atwoods|orscheln|murdoch'?s|"
            r"north 40|big r|tractor supply|feed mill|agri-?(products|power|supply|center)|seed|pet (food|"
            r"supply))\b"
        ),
    ),
    (
        "tack_store",
        (
            r"\b(harness (shop|maker)|tack|saddlery|saddle (shop|maker|company)|saddles|western (wear|store|"
            r"outfitters)|boot barn|cavender|equestrian (store|shop|outfitters)|horse supply|leather|boots)\b"
        ),
    ),
    ("trailer_dealer", r"\b(trailers?)\b"),
    (
        "other",
        (
            r"\b(farm stand|fruit|u-?pick|pick your own|produce|orchards?|vegetables|eggs|farmers market|"
            r"farm market|nursery|garden cent\w*|fishing|tackle shop|bait|lawn|landscap\w*|wealth|security|"
            r"church|parking|saloon|pub|grill|cafe|bakery|salon|winery|vineyard|brewery|interiors?)\b"
        ),
    ),
    ("sales_auction", r"\b(horse sales?|auction\w*|sale company|production sale)\b"),
    ("hauler", r"\b(horse transport\w*|equine transport\w*|hauling|horse shipping|livestock transport\w*)\b"),
    (
        "venue",
        (
            r"\b(arena|event cent(er|re)|expo|fairgrounds?|showgrounds?|show grounds|coliseum|race ?track|"
            r"race ?course|downs|rodeo|park ?(and|&) ?arena|horse park|polo)\b"
        ),
    ),
    (
        "club",
        r"\b(club|association|assn|society|federation|4-?h|saddle club|riders|posse|council|league|alliance|chapter)\b",
    ),
    ("rescue", r"\b(rescue|sanctuary|adoption|retirement|retired (race)?horses|second chance|rehom\w*)\b"),
    (
        "trail_park",
        (
            r"\b(horse trails?|state park|national forest|trail ?head|horse camp(ground)?|campground|"
            r"equestrian camp|trail system|wilderness|recreation area)\b"
        ),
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
            (
                r"\b(saddle|bridle|halter|bit|breeches|show shirt|boots?|spurs|girth|cinch|pad|bell boots|wraps|"
                r"tack|jeans|hat|apparel|western)\b"
            ),
            re.I,
        ),
    ),
    (
        "feed_store",
        re.compile(
            (
                r"\b(feed|hay|grain|pellets?|supplements?|dewormer|seed|fertili[sz]er|chicken|poultry|cattle feed|"
                r"pet food|bedding|shavings)\b"
            ),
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
    (
        r"\b(horses?|horseback|horsemanship|equine|equestrian|riding|stables?|ranch|tack|saddle\w*|"
        r"farrier|rodeo|pony|ponies|barrel|roping|reining|dressage|hunter|jumper|polo|foal|stallion|mare|"
        r"hoof|carriage|bridle)\b"
    ),
    re.I,
)

GENERIC_BARN = re.compile(r"\b(stables?|barn|equestrian cent(er|re))\b", re.I)
DESC_W = {"therapy_riding": 1.75, "rescue": 1.75, "vet": 1.75, "farrier": 1.75, "other": 2.5}
LOWER_SRC = {"feed_store": 1.0, "stud_farm": 2.5, "trainer": 2.5, "farrier": 3.0, "trailer_dealer": 2.5}

PARKED = re.compile(
    (
        r"(domain (is )?for sale|buy this domain|this domain|parked free|account suspended|coming soon|"
        r"under construction|page not found|404)"
    ),
    re.I,
)

# Google first types that are plainly not a horse business (hotel, trucking, caterer...).
# Only used when nothing but the name says "horse".
HARD_NON_HORSE_G = re.compile(
    (
        r"\b(hotel|resort|motel|inn|bed (and|&) breakfast|vacation|holiday|cottage|cabin rental|"
        r"restaurant|bar|pub|brewery|brewpub|winery|distillery|caterer|catering|bartending|food truck|"
        r"metal|welding|welder|fabricat\w*|machine shop|steel|auto|car (repair|wash)|body shop|freight|"
        r"logistics|courier|plumb\w*|electric\w*|roofing|construction|contractor|real estate|apartment|"
        r"storage|salon|spa|church|law firm|attorney|bank|gym|fitness|tattoo|golf|casino|pizza|cafe|"
        r"coffee|bakery|grocery|liquor|wedding|banquet|night ?club|hardware|lumber|landscap\w*|"
        r"tree service|excavat\w*|septic|towing|motorcycle|boat|marine|software|marketing|media|printing|"
        r"sign shop)\b"
    ),
    re.I,
)
# Google types we map to a horse type that are also common for non-horse firms
# (a trucking company is a horse hauler only if something besides the name says horse).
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
    (
        r"\b(resort|hotel|motel|inn|airbnb|vrbo|cottage|cabins?|tavern|saloon|pub|grill|bbq|pizza|cafe|"
        r"brewing|brewery|winery|distillery|catering|caterers?|transport|trucking|freight|logistics|metal|"
        r"metals|welding|fabrication|works|construction|roofing|plumbing|electric|auto|motors|"
        r"motorcycles?|cycles|tattoo|press|media|software|capital|ventures|realty|apartments?|storage|"
        r"mobile bar|bartending|events? rental)\b"
    ),
    re.I,
)
HORSE_TRADE_IN_NAME = re.compile(
    r"\bhorses? (transport\w*|haul\w*|trailers?|ship\w*|motel|hotel|inn|resort|lodg\w*|camp\w*|cabins?|works?)\b", re.I
)
# Words in a name that only a horse business uses; these names are never "horse only in the name"
STRONG_HORSE_NAME = re.compile(
    (
        r"\b(equine|equestrian|saddle\w*|tack|farrier|horseshoe\w*|quarter horses?|sport ?horses?|"
        r"performance horses?|barrel horses?|miniature horses?|paint horses?|horsemanship|boarding|"
        r"horse farms?|ranch supply|feed|barrels?|percherons?|thoroughbreds?|appaloosas?|arabians?|"
        r"morgans?|dressage|reining|cutting|roping|hunters?|jumpers?|eventing|foals?|stallions?|stud)\b"
    ),
    re.I,
)
# "Iron Horse", "Crazy Horse", "Dark Horse": a horse word used as a brand, not about horses
HORSE_IDIOM = re.compile(
    (
        r"\b(iron|crazy|dark|black|white|red|steel|trojan|pale|war|sea|rocking|hobby|mad|lone|copper|"
        r"silver|blue|flying|galloping|stalking|charging|high)\s+horses?\b"
    ),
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
    (
        r"\b(horses?|horseback|horsemanship|equine|equestrian|riding|stables?|tack|saddle\w*|farrier|"
        r"rodeo|pony|ponies|barrel rac\w*|roping|reining|dressage|polo|foals?|stallions?|mares?|hoof|"
        r"carriage|boarding|trail rides?|sleigh|wagon rides?|hay ?rides?|hippotherap\w*|racing|"
        r"race ?track|racecourse|downs|jockey\w*|thoroughbreds?|quarter horses?)\b"
    ),
    re.I,
)
J_GTYPE = re.compile(
    r"^(hotel|resort hotel|hotel resort|motel|casino|casino hotel|wedding .*|weigh station|"
    r"live music venue|music.*|.*entertainment.*|veterans.*|cattle farm|farming and cattle raising|"
    r"beef .*)$"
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
