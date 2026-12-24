"""What a signed-out visitor must get from the live site. One line per promise; nothing here signs in or saves."""

from __future__ import annotations

from dataclasses import dataclass

MEMBER = "horsegpt.com"
ADMIN = "admin.horsegpt.com"


@dataclass(frozen=True)
class Rule:
    host: str
    path: str
    status: int
    why: str
    has: str = ""  # text the answer must hold
    to: str = ""  # where a redirect must lead
    healthy: tuple[str, ...] = ()  # fields the JSON answer must have as true
    headers: tuple[str, ...] = ()  # headers the answer must carry


SAFE_HEADERS = ("strict-transport-security", "x-content-type-options", "x-frame-options")

RULES = (
    Rule(MEMBER, "/", 200, "front page opens", has="<h1", headers=SAFE_HEADERS),
    Rule(MEMBER, "/sign-in", 200, "sign-in opens", has="Sign in", headers=SAFE_HEADERS),
    Rule(MEMBER, "/help", 200, "help opens", has="Help"),
    Rule(MEMBER, "/legal/privacy", 200, "privacy page opens", has="Privacy"),
    Rule(MEMBER, "/legal/terms", 200, "terms page opens", has="Terms"),
    Rule(MEMBER, "/offline", 200, "no-signal page opens", has="signal"),
    Rule(MEMBER, "/sw.js", 200, "offline helper is served", has="fetch"),
    Rule(MEMBER, "/manifest.webmanifest", 200, "install file is served", has="HorseGPT"),
    Rule(MEMBER, "/api/health", 200, "database, sign-in, files, AI and payments answer",
         healthy=("ok", "db", "auth", "storage", "ai", "stripe")),
    Rule(MEMBER, "/chat", 307, "AI chat asks for sign-in", to=f"https://{MEMBER}/sign-in?next=%2Fchat"),
    Rule(MEMBER, "/horses", 307, "horses ask for sign-in", to=f"https://{MEMBER}/sign-in?next=%2Fhorses"),
    Rule(MEMBER, "/api/events", 401, "member data is closed without sign-in", has="Sign in first"),
    Rule(MEMBER, "/studio/roadmap", 307, "studio lives on the admin address", to=f"https://{ADMIN}/admin/roadmap"),
    Rule(ADMIN, "/sign-in", 200, "admin sign-in opens", has="Sign in", headers=SAFE_HEADERS),
    Rule(ADMIN, "/", 307, "admin home asks for sign-in", to=f"https://{ADMIN}/sign-in?next=%2Fadmin"),
    Rule(ADMIN, "/admin/members", 307, "member list asks for sign-in",
         to=f"https://{ADMIN}/sign-in?next=%2Fadmin%2Fmembers"),
    Rule(ADMIN, "/horses", 307, "member screens stay off the admin address", to=f"https://{ADMIN}/admin"),
    Rule(ADMIN, "/api/events", 404, "member data stays off the admin address", has="Not found"),
)
