"""Faults outside reviewers kept finding, looked for in the database files a branch adds. Used by preflight.py.
Each look was tried on 86 commits that failed a review and 80 with database files that passed one (Handoffs, Dec 25 to
29, 2026). MEASURED holds what it found; looks with too many false alarms were left out (.blueprint/speed/plan.yaml).
They read words, not behaviour: a finding is a place to look, and no finding doesn't mean the work is right.
A finding that is fine as it is gets one line in the same database file, which the next run still prints:
  -- looked: <look> <name>: <why it is fine>"""

import re
from collections.abc import Iterator
from dataclasses import dataclass, field

# look: (failed reviews it would have caught, failed reviews with that fault, names it was wrong about in passed work)
MEASURED = {"teen-words": (5, 9, 11), "account-delete": (2, 5, 3), "parent-sees": (2, 4, 4), "change-by-id": (1, 1, 4)}

FUNCTION = re.compile(r'create\s+(?:or\s+replace\s+)?function\s+(?:"?horsegpt(?:_lockbox)?"?\.)?"?(\w+)"?\s*'
                      r'\((.*?)(\$\w*\$)(.*?)\3([^;]*);', re.S | re.I)
TABLE = re.compile(r"create table (?:if not exists )?horsegpt\.(\w+)\s*\((.*?)\n\s*\)[^;\n]*;", re.S | re.I)
ALTER = re.compile(r'alter table (?:only )?(?:if exists )?"?horsegpt"?\."?(\w+)"?([^;]*);', re.I)
GRANT = re.compile(r"grant\s+(?:execute|all)[^;]*?\bon\s+function\s+([^;]*?)\s+to\s+([^;]*);", re.S | re.I)
COMMENT = re.compile(r"--[^\n]*")
LOOKED = re.compile(r"--\s*looked:\s*([a-z-]+)\s+(\w+):\s*(\S.{14,})")
CALL = re.compile(r"\bhorsegpt(?:_lockbox)?\.(\w+)\s*\(", re.I)
DEEP = 3  # how many helpers down a rule may sit and still count as asked

GROUP = r"(?:barn_id|farm_id|page_id|business_id|household_id|circle_id|club_id|group_id)"
SHARED = re.compile(rf"^\s*{GROUP}\s+uuid", re.M | re.I)
SHARED_LATER = re.compile(rf'add column (?:if not exists )?"?{GROUP}\b', re.I)
PART_OF = re.compile(r'^\s*"?\w+"?\s+uuid\b[^,\n]*?references\s+horsegpt\.(\w+)[^,\n]*?on delete cascade', re.I | re.M)
MAKER_GOES = re.compile(r'^\s*"?(?:created_by|added_by|made_by|typed_by|logged_by|author_id|recorded_by)"?\s+uuid\b'
                        r"[^,\n]*?references\s+(?:auth\.users|horsegpt\.profiles)\b[^,\n]*on delete cascade",
                        re.I | re.M)
BEFORE_ACCOUNT_GOES = re.compile(r'before delete on "?auth"?\."?users"?[^;]*?execute (?:function|procedure)\s+'
                                 r'"?horsegpt"?\."?(\w+)', re.I | re.S)

WORDS = re.compile(r"\bp_(?:\w*_)?(?:note|notes|words|message|reason|body|comment|answer|why)\s+text\b|"
                   r"->>\s*'(?:note|notes|words|message|reason|body|comment|answer|why)'", re.I)
SENDS = re.compile(r"horsegpt\.(?:_?notify\w*|\w*_tell\w*)\(", re.I)
TEEN_RULE = re.compile(r"youth_message_rule|contact_can_reach|dm_can_message|youth_|is_minor_account|minor", re.I)
MAY_WRITE_TO_TEENS = re.compile(r"youth_message_rule|contact_can_reach", re.I)
STAFF_ONLY = re.compile(r"if not \(?horsegpt\.(?:is_admin|is_staff|staff_can)\(", re.I)
FREE_WORDS = re.compile(r"^\s*(?:body|note|notes|words|message|comment|answer|reason)\s+text", re.M | re.I)

TYPED_ID = re.compile(r"\bnew\.(?:source_id|ref_id|target_id|subject_id)\b", re.I)
CHANGES = re.compile(r"\b(?:update|delete\s+from)\s+horsegpt\.(\w+)", re.I)
WHO_ASKS = re.compile(r"auth\.uid\(\)", re.I)


@dataclass(frozen=True)
class Found:
    look: str
    name: str
    file: str
    why: str
    answer: str = ""  # why someone who looked says it is fine


@dataclass(frozen=True)
class Function:
    file: str
    head: str  # its values and how it runs
    body: str

    @property
    def trigger(self) -> bool:
        return bool(re.search(r"returns\s+trigger", self.head, re.I))

    @property
    def full_rights(self) -> bool:
        return bool(re.search(r"security\s+definer", self.head, re.I))


@dataclass
class Read:
    """Everything a set of database files makes. A later file wins, like in the database."""
    functions: dict[str, Function] = field(default_factory=dict)
    tables: dict[str, tuple[str, str]] = field(default_factory=dict)  # name: its file, its columns
    shared: set[str] = field(default_factory=set)
    members_may_call: set[str] = field(default_factory=set)
    before_account_goes: set[str] = field(default_factory=set)


def read(files: dict[str, str]) -> Read:
    out = Read()
    for file, words in sorted(files.items()):
        text = COMMENT.sub("", words)
        for m in FUNCTION.finditer(text):
            out.functions[m[1]] = Function(file, m[2] + m[5], m[4])
        for name, columns in TABLE.findall(text):
            out.tables.setdefault(name, (file, columns))
        out.shared |= {name for name, change in ALTER.findall(text) if SHARED_LATER.search(change)}
        out.before_account_goes |= set(BEFORE_ACCOUNT_GOES.findall(text))
        for names, who in GRANT.findall(text):
            if re.search(r"\b(?:authenticated|anon|public)\b", who):
                out.members_may_call |= set(re.findall(r'"?(\w+)"?\s*\(', names))
    return out


def join(old: Read, new: Read) -> Read:
    return Read(old.functions | new.functions, new.tables | old.tables, old.shared | new.shared,
                old.members_may_call | new.members_may_call, old.before_account_goes | new.before_account_goes)


def asks(name: str, rule: re.Pattern, every: Read, down: int = DEEP, seen: frozenset = frozenset()) -> bool:
    """The rule is in this function, or in a helper it calls, up to DEEP helpers down."""
    f = every.functions.get(name)
    if f is None:
        return False
    return bool(rule.search(f.body)) or (down > 0 and any(
        asks(helper, rule, every, down - 1, seen | {name}) for helper in set(CALL.findall(f.body)) - seen - {name}))


def teen_words(new: Read, every: Read) -> Iterator[Found]:
    for name, f in new.functions.items():
        if name in every.members_may_call and not f.trigger and not name.startswith(("admin_", "svc_")) \
                and WORDS.search(f.head + f.body) and SENDS.search(f.body) and not STAFF_ONLY.search(f.body) \
                and not asks(name, TEEN_RULE, every):
            yield Found("teen-words", name, f.file, "a member's own words go with a notice to someone else, and "
                        "nothing asks whether an adult is writing to a teen (youth_message_rule)")


def change_by_id(new: Read, every: Read) -> Iterator[Found]:
    for name, f in new.functions.items():
        if f.trigger and f.full_rights and TYPED_ID.search(f.body) and (changed := CHANGES.search(f.body)) \
                and not asks(name, WHO_ASKS, every):
            yield Found("change-by-id", name, f.file, f"it changes {changed[1]} by an id a member may have typed, with "
                        "full rights and no check that the row is theirs")


def account_delete(new: Read, every: Read) -> Iterator[Found]:
    shared = every.shared | {t for t, (_, columns) in every.tables.items() if SHARED.search(columns)}
    for _ in range(DEEP):  # a line of a barn's policy is the barn's too
        shared |= {t for t, (_, columns) in every.tables.items() if shared & set(PART_OF.findall(columns))}
    handed_on = " ".join(every.functions[f].body for f in every.before_account_goes if f in every.functions)
    for name, (file, columns) in new.tables.items():
        if name in shared and MAKER_GOES.search(columns) and not re.search(rf"\b{name}\b", handed_on):
            yield Found("account-delete", name, file, "a barn or group loses these rows when the helper who typed them "
                        "deletes their account; hand them to its owner first, like money_barn_handover does")


def parent_sees(new: Read, every: Read) -> Iterator[Found]:
    seen = " ".join(f.body for name, f in every.functions.items() if "guardian" in name)
    for table, (file, columns) in new.tables.items():
        if not FREE_WORDS.search(columns) or re.search(rf"\b{table}\b", seen):
            continue
        writes = re.compile(rf"insert\s+into\s+horsegpt\.{table}\b", re.I)
        if any(writes.search(f.body) and asks(name, MAY_WRITE_TO_TEENS, every) for name, f in new.functions.items()):
            yield Found("parent-sees", table, file, "words to or from a teen are kept here, and a linked parent isn't "
                        "shown them (guardian_teen_activity)")


LOOKS = (teen_words, account_delete, parent_sees, change_by_id)


def found_in(new_files: dict[str, str], old_files: dict[str, str]) -> list[Found]:
    """What the new files bring, with the answer of whoever looked. A function that already had it is left out."""
    old, new = read(old_files), read(new_files)
    every = join(old, new)
    again = Read({n: old.functions[n] for n in new.functions if n in old.functions})
    before = {(f.look, f.name) for look in LOOKS for f in look(again, old)}
    answers = {(look, name): why.strip() for text in new_files.values() for look, name, why in LOOKED.findall(text)}
    return [Found(f.look, f.name, f.file, f.why, answers.get((f.look, f.name), ""))
            for look in LOOKS for f in look(new, every) if (f.look, f.name) not in before]
