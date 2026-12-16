"""Checks for classify_types.py on cases from the Dec 16 spot checks. Run: python3 web/scripts/directory/test_classify_types.py"""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from classify_types import classify

def row(name, g="", desc="", services="", group="equine", n=0, cats=""):
    return {"name": name, "google_types": g, "type_label": g.split(",")[0], "description": desc, "services": services,
            "listing_group": group, "n_products": str(n), "product_cats": cats}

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
]

bad = 0
for r, want in CASES:
    got = classify(r)[0]
    if got != want:
        bad += 1
        print(f"FAIL {r['name']}: got {got}, want {want}")
print(f"{len(CASES) - bad}/{len(CASES)} pass")
sys.exit(1 if bad else 0)
