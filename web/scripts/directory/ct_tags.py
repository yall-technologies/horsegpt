"""Disciplines, services and breeds found in a listing (split from classify_types.py)."""

import re

from ct_signals import SPAM, site_parts

# Riding disciplines (clean list; services and business types live elsewhere now)
DISC = [
    ("Barrel racing", r"\b(barrel (rac\w*|horses?|futurit\w*|prospects?)|barrels|barrel racer)\b"),
    ("Pole bending", r"\bpole bending\b"),
    (
        "Roping",
        (
            r"\b(team roping|tie[- ]down (roping|ropers?|calf)|calf roping|breakaway|rop(ing|er|ers)|"
            r"heading and heeling|heel(ing|er) horses?|head(ing|er) horses?)\b"
        ),
    ),
    ("Reining", r"\b(reining|reiners?|nrha)\b"),
    ("Cutting", r"\b(cutting (horses?|horse training|futurity)|ncha|cutters)\b"),
    ("Reined cow horse", r"\b(reined cow horse|working cow horse|cow horse|nrcha|boxing)\b"),
    (
        "Ranch riding and versatility",
        (
            r"\b(ranch (riding|versatility|sorting)|ranch horse (versatility|shows?|association|competition)|"
            r"versatility ranch|ranch trail)\b"
        ),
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
        (
            r"\b(thoroughbred racing|horse racing|racehorses?|race horses?|racing stables?|pinhooking|"
            r"quarter horse racing|race ?track)\b"
        ),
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
        (
            r"\b(rodeo(?! (diner|drive|dr|road|rd|cafe|restaurant|grill))|bull riding|bronc|steer wrestling|"
            r"bulldogging|goat tying)\b"
        ),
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
        (
            r"\b(horses? for sale|sale horses|ponies for sale|prospects for sale|(mares?|geldings?|stallions?|"
            r"foals?|yearlings?) for sale)\b"
        ),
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
        (
            r"\b(warmbloods?|hanoverians?|oldenburgs?|kwpn|dutch warmbloods?|holsteiners?|trakehners?|"
            r"westphalians?|swedish warmbloods?|sport horses?)\b"
        ),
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
        (
            r"\b(welsh (ponies|pony|cobs?)|connemaras?|shetlands?|dales ponies|dales pony|"
            r"pony of the americas|chincoteague)\b"
        ),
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
