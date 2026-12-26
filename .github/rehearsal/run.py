"""Rehearsal only: runs the steps of db-backup.yml, word for word, against a made-up local database."""
import os
import subprocess
import sys
from pathlib import Path

import yaml

flow = yaml.safe_load(Path(".github/workflows/db-backup.yml").read_text())
tmp = Path(os.environ["RUNNER_TEMP"])
base = {**os.environ, "CLOUD_STORE_URL": "http://127.0.0.1:8099/functions/v1/cloud-store", "FOLDER": "nightly",
        "PGIMG": flow["jobs"]["backup"]["env"]["PGIMG"]}
KEYS = {"SUPABASE_DB_URL": os.environ["LOCAL_DB_URL"], "BACKUP_ENCRYPTION_KEY": "rehearsal only " + os.environ["GITHUB_RUN_ID"],
        "KEEP": "14"}


def job(name, only=None, **more):
    env_file, out_file = tmp / f"{name}.env", tmp / f"{name}.out"
    env_file.write_text(""), out_file.write_text("")
    env = {**base, **more, "GITHUB_ENV": str(env_file), "GITHUB_OUTPUT": str(out_file)}
    for step in flow["jobs"][name]["steps"]:
        if "run" not in step or (step.get("if") == "failure()") != (only == "notes"):
            continue
        env.update(line.split("=", 1) for line in env_file.read_text().splitlines())
        mine = {k: more.get(k, KEYS.get(k, "")) for k in step.get("env", {})}
        print(f"##[group]{name}: {step['name']}", flush=True)
        code = subprocess.run(["bash", "-e", "-c", step["run"]], env={**env, **mine}).returncode
        print(f"##[endgroup]\n{name}: {step['name']}: exit {code}", flush=True)
        env.update(line.split("=", 1) for line in env_file.read_text().splitlines())
        if code:
            return code, env
    return 0, env


def must(ok, what):
    print(("PASS " if ok else "FAIL ") + what, flush=True)
    if not ok:
        sys.exit(1)


code, env = job("backup")
must(code == 0, "a good backup is taken, checked, locked and saved")
stamp = env["STAMP"]
code, _ = job("open", STAMP=stamp)
must(code == 0, "the saved copy comes back, opens and restores; old ones trimmed")
subprocess.run(["docker", "rm", "-f", "hg-open"], capture_output=True)
subprocess.run(["rm", "-rf", str(tmp / "copy"), str(tmp / "work")])
code, _ = job("open", STAMP=stamp, BACKUP_ENCRYPTION_KEY="another key")
must(code != 0, "another key does not open it")
again = subprocess.run([sys.executable, "scripts/backup_cloud.py", "save", "nightly", str(tmp / "locked"), stamp], env=env,
                       capture_output=True, text=True)
print(again.stderr[-300:])
must(again.returncode != 0 and "409" in again.stderr, "a saved backup can't be written over")
trim = subprocess.run([sys.executable, "scripts/backup_cloud.py", "trim", "nightly", "3"], env=env)
must(trim.returncode != 0, "nobody can trim below the least number of nights")
other = subprocess.run([sys.executable, "scripts/pull_state.py", "take", str(tmp / "x")], env=env)
must(other.returncode != 0, "a folder of another job stays shut")
gone = KEYS["SUPABASE_DB_URL"].rsplit("/", 1)[0] + "/not_there"
code, env = job("backup", SUPABASE_DB_URL=gone)
must(code != 0, "a backup that can't be taken fails")
code, _ = job("backup", only="notes", **{k: env[k] for k in ("BACKUP_DIR", "STAMP")})
must(code == 0, "and its notes are kept")

sys.path.insert(0, "scripts")
os.environ.update(CLOUD_STORE_URL=base["CLOUD_STORE_URL"], BACKUP_ENCRYPTION_KEY=KEYS["BACKUP_ENCRYPTION_KEY"])
import backup_crypto  # noqa
import cloud_store  # noqa

store = cloud_store.CloudStore("nightly")
listed = store._ask("list")["files"]
must(all(f["saved"].startswith("20") for f in listed), "the storage gives its own time for each file")
note = next(n for n in store.parts() if n.endswith(".errors.txt.enc"))
must(not [n for n in store.parts() if n.endswith(".txt")], "no note is kept unlocked")
back = tmp / "note"
back.mkdir()
must(backup_crypto.decrypt_file(store.get(note, back), back / "open", backup_crypto.key_from_env()).stat().st_size > 0,
     "the locked note opens with the key")
name = "horsegpt_app_20261226T000000Z.errors.txt.enc"
real, lost = cloud_store._send, []


def loses_the_answer(url, method="GET", data=None, headers=None):
    if method == "PUT" and not lost:
        lost.append(real(url, method, data, headers))  # it got in; now the same link is used again, as after a lost answer
    return real(url, method, data, headers)


cloud_store._send = loses_the_answer
(tmp / name).write_bytes(b"x" * 1000)
store.put(tmp / name)
cloud_store._send = real
must(store.get(name, back).read_bytes() == b"x" * 1000 and bool(lost), "a file whose answer was lost counts as saved")
print(subprocess.run([sys.executable, "scripts/backup_cloud.py", "fetch", "nightly", str(tmp / "newest")], env=env,
                     capture_output=True, text=True).stdout)
must((tmp / "newest" / f"horsegpt_app_{stamp}.dump.enc").exists(), "after a failed night the newest whole backup is still the good one")
