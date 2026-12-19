"""classify(row): one main type + extra tags for a directory listing (split from classify_types.py)."""

import collections
import re

from ct_signals import (
    AMBIG_G,
    ASSOC_NAME,
    DESC_W,
    FARMNAME,
    GENERIC_BARN,
    HARD_NON_HORSE_G,
    HORSE,
    HORSE_IDIOM,
    HORSE_TRADE_IN_NAME,
    LOWER_SRC,
    NONHORSE_NAME,
    P,
    R,
    S,
    SPAM,
    STRONG_HORSE_NAME,
    rule_j,
    site_parts,
)
from ct_labels import G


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
