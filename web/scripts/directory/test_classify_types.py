"""Checks for classify_types.py on cases from the Dec 16 spot checks.

Run: python3 web/scripts/directory/test_classify_types.py"""

import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from classify_types import classify, disciplines_and_services


def row(name, g="", desc="", services="", group="equine", n=0, cats=""):
    return {
        "name": name,
        "google_types": g,
        "type_label": g.split(",")[0],
        "description": desc,
        "services": services,
        "listing_group": group,
        "n_products": str(n),
        "product_cats": cats,
    }


CASES = [
    (row("Grimes Veterinary Services", "stud_farm", services="Breeding|Veterinary"), "vet"),
    (row("Valley Farrier Services", "Horseshoe smith, Horse breeder"), "farrier"),
    (row("Squaw Valley Riding Club", "Stable"), "club"),
    (row("Dream Rider Equestrian Therapy", "Horse riding school"), "therapy_riding"),
    (row("Taylor Racing Stable", "Horse riding field"), "trainer"),
    (row("Stable Branch", "River"), "other"),
    (row("Daves Tackle Shop", "feed_store"), "other"),
    (row("Brown Hay & Grain", "Animal feed store"), "feed_store"),
    (row("Dover Saddlery", "Tack shop, Equestrian store", n=1500, cats="Saddles | Bridles | Breeches"), "tack_store"),
    (row("Dfw Fence Contractors LLC", group="non_equine"), "non_horse"),
    (row("Gifted Horses"), "unsure"),
    (row("Muddy Horse Farms"), "farm_ranch"),
    (row("Yonies Harness Shop LLC", "Equestrian facility"), "tack_store"),
    (
        row("Cades Cove Riding Stables", "Stable, Horseback riding service", desc="Ride scenic trails in the Smokies."),
        "trail_rides",
    ),
    # Dec 16 fix: "horse" only in the name of a non-horse business
    (row("Iron Horse Resort", "Resort hotel"), "other"),
    (row("Crazy Horse Transport", "Trucking company"), "other"),
    (row("Dark Horse Metal Works"), "other"),
    (row("Gaited Horse Mobile Bar", "Bartending service"), "other"),
    (row("Smith Horse Transport", "Trucking company"), "hauler"),
    (row("D Bar K Quarter Horses"), "breeder"),
    (row("Pine Creek Horse Resort"), "guest_ranch"),
    (row("Kentucky Thoroughbred Association", "Horse breeder"), "club"),
    # 20261216j: non-horse listings with no horse words -> other
    (row("Iron Horse Event Center", "Wedding venue"), "other"),
    (row("Horseshoe Bossier City", "Hotel"), "other"),
    (row("Shady Grove Dude Ranch Weigh Station", "Weigh station"), "other"),
    (row("Dellinger Farms", "Stud farm", desc="Locally grown, grass fed beef"), "other"),
    (row("Roan Creek Marine Corps League", "Non-profit organization"), "other"),
    (row("Lone Mountain Ranch", "Resort hotel"), "guest_ranch"),
]

bad = 0
for r, want in CASES:
    got = classify(r)[0]
    if got != want:
        bad += 1
        print(f"FAIL {r['name']}: got {got}, want {want}")
# Disciplines, services and breeds (Dec 16 v2 spot checks)
EXTRA = [
    (
        row("Cranky Horse Swivels", "Horse trainer", desc="Don't tie down, tie up with the Cranky Horse Swivel."),
        "trainer",
        "",
        "Roping",
        False,
    ),
    (row("Smith Team Roping Horses", "Horse trainer"), "trainer", "", "Roping", True),
    (
        row(
            "Tietjen Performance Horses",
            "Horse trainer",
            desc="Horses for sale, Quarter horses. Training, Boarding and Breeding.",
        ),
        "trainer",
        "",
        "Training",
        True,
    ),
    (
        row("Short Creek Farm", "Horse breeder", desc="Naturally gaited Tennessee Walking Horses bred since 1989."),
        "breeder",
        "",
        "Tennessee Walking Horse",
        True,
    ),
    (
        row("LowCountry Acres", "Horse breeder", desc="Specializing in breeding European Brabants"),
        "breeder",
        "",
        "Draft horse",
        True,
    ),
    (row("Maybe Barn", "Stable"), "trainer", "weak: name", "Training", False),
]
for r, main, basis, want, present in EXTRA:
    d, sv, br = disciplines_and_services(r, main, basis)
    if (want in d + sv + br) != present:
        bad += 1
        print(f"FAIL {r['name']}: {want} {'missing' if present else 'should not be there'} ({d}, {sv}, {br})")
CASES += EXTRA
print(f"{len(CASES) - bad}/{len(CASES)} pass")
sys.exit(1 if bad else 0)
