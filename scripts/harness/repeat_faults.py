"""Faults outside reviewers kept finding, looked for in the database files a branch adds. Used by preflight.py.
They read words, not behaviour. A finding is a place to look, never a stop, and no finding doesn't mean the work is
right. How often each was right and wrong on real reviews is in .blueprint/speed/quick_checks.yaml.
A finding that is fine as it is gets one line in the same database file, and is only counted after that:
  -- looked: <look> <name>: <why it is fine>"""

import re
from collections.abc import Iterator
from dataclasses import dataclass, field

FUNCTION = re.compile(r'create\s+(?:or\s+replace\s+)?function\s+(?:"?horsegpt(?:_lockbox)?"?\.)?"?(\w+)"?\s*'
                      r'\((.*?)(\$\w*\$)(.*?)\3([^;]*);', re.S | re.I)
TABLE = re.compile(r"create table (?:if not exists )?horsegpt\.(\w+)\s*\((.*?)\n\s*\)[^;\n]*;", re.S | re.I)
ALTER = re.compile(r'alter table (?:only )?(?:if exists )?"?horsegpt"?\."?(\w+)"?([^;]*);', re.I)
GRANT = re.compile(r"grant\s+(?:execute|all)[^;]*?\bon\s+function\s+([^;]*?)\s+to\s+([^;]*);", re.S | re.I)
COMMENT = re.compile(r"--[^\n]*")
LOOKED = re.compile(r"--\s*looked:\s*([a-z-]+)\s+(\w+):\s*(\S.{14,})")
TRIGGER = re.compile(r'create\s+(?:or\s+replace\s+)?(?:constraint\s+)?trigger\s+"?\w+"?\s+([^;]*?)\bon\s+"?horsegpt"?\.'
                     r'"?(\w+)"?[^;]*?execute\s+(?:function|procedure)\s+"?horsegpt"?\."?(\w+)', re.I)
WRITES = re.compile(r"\b(?:insert\s+into|update)\s+horsegpt\.(\w+)", re.I)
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
TO_ADMINS = re.compile(r"\bfrom\s+horsegpt\.admins\b", re.I)
STAFF_ONLY = re.compile(r"if not \(?horsegpt\.(?:is_admin|is_staff|staff_can)\(", re.I)
FREE_WORDS = re.compile(r"^\s*(?:body|note|notes|words|message|comment|answer|reason)\s+text\b(?![^\n]*\bin\s*\(')",
                        re.M | re.I)  # a column that holds one of a few set words is not free words

TYPED_ID = re.compile(r"\bnew\.(?:source_id|ref_id|target_id|subject_id)\b", re.I)
# Hiding or holding what was reported is meant to reach other members' rows, so that is not counted.
CHANGES = re.compile(r"\b(?:update|delete\s+from)\s+horsegpt\.(\w+)\b"
                     r"(?!\s+(?:\w+\s+)?set\s+(?:hidden_at|held_at)\s*=)", re.I)
WHO_ASKS = re.compile(r"auth\.uid\(\)", re.I)


@dataclass(frozen=True)
class Found:
    look: str
    name: str
    file: str
    why: str
    line: int
    answer: str = ""  # why someone who looked says it is fine


@dataclass(frozen=True)
class Function:
    file: str
    head: str  # its values and how it runs
    body: str
    line: int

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
    tables: dict[str, tuple[str, str, int]] = field(default_factory=dict)  # name: its file, columns and line
    shared: set[str] = field(default_factory=set)
    members_may_call: set[str] = field(default_factory=set)
    before_account_goes: set[str] = field(default_factory=set)
    on_write: dict[str, set[str]] = field(default_factory=dict)  # table: what runs by itself when a row is written


def line_of(text: str, place: int) -> int:
    return text.count("\n", 0, place) + 1


def read(files: dict[str, str]) -> Read:
    out = Read()
    for file, words in sorted(files.items()):
        text = COMMENT.sub("", words)
        for m in FUNCTION.finditer(text):
            out.functions[m[1]] = Function(file, m[2] + m[5], m[4], line_of(text, m.start()))
        for m in TABLE.finditer(text):
            out.tables.setdefault(m[1], (file, m[2], line_of(text, m.start())))
        for when, table, name in TRIGGER.findall(text):
            if re.search(r"\b(?:insert|update)\b", when, re.I):
                out.on_write.setdefault(table, set()).add(name)
        out.shared |= {name for name, change in ALTER.findall(text) if SHARED_LATER.search(change)}
        out.before_account_goes |= set(BEFORE_ACCOUNT_GOES.findall(text))
        for names, who in GRANT.findall(text):
            if re.search(r"\b(?:authenticated|anon|public)\b", who):
                out.members_may_call |= set(re.findall(r'"?(\w+)"?\s*\(', names))
    return out


def join(old: Read, new: Read) -> Read:
    return Read(old.functions | new.functions, new.tables | old.tables, old.shared | new.shared,
                old.members_may_call | new.members_may_call, old.before_account_goes | new.before_account_goes,
                {t: old.on_write.get(t, set()) | new.on_write.get(t, set()) for t in old.on_write | new.on_write})


def asks(name: str, rule: re.Pattern, every: Read, writes: bool = False, down: int = DEEP,
         seen: frozenset = frozenset()) -> bool:
    """The rule is in this function or in a helper it calls, up to DEEP down. With writes, also in what runs by itself
    when it saves a row."""
    f = every.functions.get(name)
    if f is None:
        return False
    if rule.search(f.body):
        return True
    then = set(CALL.findall(f.body))
    if writes:
        then = then.union(*(every.on_write.get(t, set()) for t in WRITES.findall(f.body)))
    return down > 0 and any(asks(n, rule, every, writes, down - 1, seen | {name}) for n in then - seen - {name})


def teen_words(new: Read, every: Read) -> Iterator[Found]:
    for name, f in new.functions.items():
        if name in every.members_may_call and not f.trigger and not name.startswith(("admin_", "svc_")) \
                and WORDS.search(f.head + f.body) and SENDS.search(f.body) and not STAFF_ONLY.search(f.body) \
                and not (TO_ADMINS.search(f.body) and len(SENDS.findall(f.body)) == 1) \
                and not asks(name, TEEN_RULE, every, writes=True):
            yield Found("teen-words", name, f.file, "a member's own words go with a notice to someone else, and "
                        "nothing asks whether an adult is writing to a teen (youth_message_rule)", f.line)


def change_by_id(new: Read, every: Read) -> Iterator[Found]:
    for name, f in new.functions.items():
        if f.trigger and f.full_rights and TYPED_ID.search(f.body) and (changed := set(CHANGES.findall(f.body))
                - {t for t, names in every.on_write.items() if name in names}) \
                and not asks(name, WHO_ASKS, every):
            yield Found("change-by-id", name, f.file, f"it changes {', '.join(sorted(changed))} by an id a member may "
                        "have typed, with full rights and no check that the row is theirs", f.line)


def account_delete(new: Read, every: Read) -> Iterator[Found]:
    shared = every.shared | {t for t, (_, columns, _) in every.tables.items() if SHARED.search(columns)}
    for _ in range(DEEP):  # a line of a barn's policy is the barn's too
        shared |= {t for t, (_, columns, _) in every.tables.items() if shared & set(PART_OF.findall(columns))}
    handed_on = " ".join(every.functions[f].body for f in every.before_account_goes if f in every.functions)
    for name, (file, columns, line) in new.tables.items():
        if name in shared and MAKER_GOES.search(columns) and not re.search(rf"\b{name}\b", handed_on):
            yield Found("account-delete", name, file, "a barn or group loses these rows when the helper who typed them "
                        "deletes their account; hand them to its owner first, like money_barn_handover does", line)


def parent_sees(new: Read, every: Read) -> Iterator[Found]:
    seen = " ".join(f.body for name, f in every.functions.items() if "guardian" in name)
    for table, (file, columns, line) in new.tables.items():
        if not FREE_WORDS.search(columns) or re.search(rf"\b{table}\b", seen):
            continue
        writes = re.compile(rf"insert\s+into\s+horsegpt\.{table}\b", re.I)
        if any(writes.search(f.body) and asks(name, MAY_WRITE_TO_TEENS, every) for name, f in new.functions.items()):
            yield Found("parent-sees", table, file, "words to or from a teen are kept here, and a linked parent isn't "
                        "shown them (guardian_teen_activity)", line)


LOOKS = (teen_words, account_delete, parent_sees, change_by_id)


def found_in(new_files: dict[str, str], old_files: dict[str, str]) -> list[Found]:
    """What the new files bring, with the answer of whoever looked. A function that already had it is left out."""
    old, new = read(old_files), read(new_files)
    every = join(old, new)
    again = Read({n: old.functions[n] for n in new.functions if n in old.functions})
    before = {(f.look, f.name) for look in LOOKS for f in look(again, old)}
    answers = {(look, name): why.strip() for text in new_files.values() for look, name, why in LOOKED.findall(text)}
    return [Found(f.look, f.name, f.file, f.why, f.line, answers.get((f.look, f.name), ""))
            for look in LOOKS for f in look(new, every) if (f.look, f.name) not in before]
