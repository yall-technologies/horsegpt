"""Which master column each heading of an eBarrelRacing results table is.

The site's offices have typed more than a hundred different headings since 1998. A heading that is not listed here is
left out and reported, never guessed."""

import re

HEADS = {
    "class": "event|evnt|class|classgo|raceclass|classgorace",
    "race": "race|raceno",
    "session": "section|session|timeslot",
    "day_class": "dayclass|classday|dayevent|dayrace",
    "day": "day|date",
    "go": "go|round",
    "division": "d|div|division",
    "div_place": "divplace|divpl|dplace|dpl",
    "go_div": "godiv",
    "class_div": "classdiv|daydiv|classgodiv",
    "place": "pl|place|plc|placing",
    "rider": "rider|ridername|contestant|contestantname|contestantsname|riderdist",
    "name": "name",
    "first": "first|firstname|rfn|fname",
    "last": "last|lastname|rln|lname",
    "horse": "horse|horsename|horsesname|hname|horses|greenhorse",
    "owner": "owner|horseowner",
    "home": "home|hometown|town|city",
    "time": "time|tme|times",
    "total_time": "totaltime|avg|average|totaltimes",
    "money": "pay|paid|money|payoff|payout|pays|award|awards|won|amtwon|moneywon|winnings|dollar|dollarwon|dollarpaid",
    "prize": "prize|prizes",
    "points": "points|pts|pnts",
    "arena": "arena",
    "producer": "proorg|orgpro|org",
    "draw": "drw|draw|drawno|no|drawing",
    "row_id": "wdtid|id",
}
OF = {word.replace(" ", ""): key for key, words in HEADS.items() for word in words.split("|")}
SIGNS = str.maketrans({"$": "dollar", "#": "no"})
TIMED = {"time", "total_time"}
WHO = {"rider", "name", "first", "last"}


def key(heading):
    """The master column of one heading, or None."""
    word = re.sub(r"[^a-z]", "", re.sub(r"\$+", "$", heading).lower().translate(SIGNS))
    return OF.get(word) or OF.get(word.removesuffix("no"))


def read(headings):
    """{column number: master column} for one table, or None when it is not a results table we can read.

    Two headings need a second look. "Name" beside "Rider" and no "Horse": the office put the horse under Rider. An
    empty heading right after a rider's name holds the last name."""
    keys = [key(h) for h in headings]
    if "name" in keys and "rider" in keys and "horse" not in keys:
        keys = [{"name": "rider", "rider": "horse"}.get(k, k) for k in keys]
    else:
        keys = ["rider" if k == "name" else k for k in keys]
    for i, k in enumerate(keys[:-1]):
        if k == "rider" and not headings[i + 1].strip():
            keys[i], keys[i + 1] = "first", "last"
    if keys.count("place") == 2:
        keys[len(keys) - 1 - keys[::-1].index("place")] = (
            "place_two"  # "PL ... Place": the site doesn't say what the second one is
        )
    if not set(keys) & (TIMED | {"money", "draw"}) or not set(keys) & (WHO | {"horse"}):
        return None
    if any(keys.count(k) > 1 for k in keys if k):
        return None  # "Rider, Time, Rider, Time": two lists side by side, or several go-rounds in one row
    return {i: k for i, k in enumerate(keys) if k}


def kind(found):
    """A draw list names who is up next; nobody has run yet."""
    return "run" if set(found.values()) & (TIMED | {"money"}) else "draw"


def unknown(headings):
    """The headings nobody has placed yet."""
    return [h for h in headings if h.strip() and not key(h)]
