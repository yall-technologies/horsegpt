"""The box the loop runs a task's test and the checks in, as they run code a task wrote.
Inside it: only its own two folders can be written, the home folder can't be read (sign-ins, keys, other work), and
there is no internet. macOS does it with sandbox-exec, Linux with bubblewrap. No such tool, no loop."""

import json
import shutil
import site
import sys
from pathlib import Path

TOOLS = ("node", "npm", "npx", "python3", "git", "bash", "ruff")
MAC, LINUX = "/usr/bin/sandbox-exec", "bwrap"


def kind() -> str:
    """Which box this computer has, or stop."""
    if sys.platform == "darwin" and Path(MAC).exists():
        return "mac"
    if sys.platform.startswith("linux") and shutil.which(LINUX):
        return "linux"
    raise SystemExit("loop: this computer can't box in what a task runs (needs sandbox-exec or bubblewrap). Stopped.")


def tools_at_home(home: Path) -> list[str]:
    """Folders under the home folder that hold the programs needed, and nothing wider."""
    places = {Path(p) for p in (sys.prefix, sys.base_prefix, site.getusersitepackages())}
    for tool in TOOLS:
        if found := shutil.which(tool):
            for program in (Path(found), Path(found).resolve()):
                folder = program.parent  # node needs the lib folder beside its bin folder
                shared = folder.parent in (home, home / ".local") or folder == home
                places.add(folder if shared else folder.parent)
    return sorted(str(p) for p in places if home in p.parents and p.exists())


def mac_rules(work: Path, scratch: Path, home: Path) -> str:
    """A later line wins over an earlier one."""
    def under(places: list[str]) -> str:
        return " ".join(f"(subpath {json.dumps(p)})" for p in places)

    return "\n".join((
        "(version 1)", "(allow default)",
        "(deny network*)",  # then only this computer itself, for a test database. Never "local" in the way out:
        '(allow network-outbound (remote ip "localhost:*"))',  # there it lets the whole internet through (seen on a Mac)
        '(allow network-bind network-inbound (local ip "localhost:*"))',
        "(deny lsopen)", "(deny appleevent-send)", "(deny job-creation)",  # no other program does it for the task
        # the keychain, where sign-ins are kept
        '(deny mach-lookup (global-name "com.apple.SecurityServer") (global-name "com.apple.securityd.xpc"))',
        f"(deny file-read* {under([str(home), '/Volumes'])})", f"(allow file-read-metadata {under([str(home)])})",
        f"(allow file-read* {under([*tools_at_home(home), str(work), str(scratch)])})",
        "(deny file-write*)", f"(allow file-write* {under([str(work), str(scratch), '/dev'])})"))


def boxed(command: list[str], work: Path, scratch: Path, home: Path) -> list[str]:
    """The command, started inside the box. work and scratch are the two folders it may write."""
    work, scratch, home = work.resolve(), scratch.resolve(), home.resolve()
    if kind() == "mac":
        return [MAC, "-p", mac_rules(work, scratch, home), *command]
    hidden = [arg for place in dict.fromkeys(("/tmp", "/run", str(home))) for arg in ("--tmpfs", place)]  # noqa: S108
    seen = [arg for place in tools_at_home(home) for arg in ("--ro-bind", place, place)]
    return [LINUX, "--unshare-all", "--die-with-parent", "--new-session", "--ro-bind", "/", "/", "--dev", "/dev",
            "--proc", "/proc", *hidden, *seen, "--bind", str(work), str(work), "--bind", str(scratch), str(scratch),
            "--chdir", str(work), "--", *command]
