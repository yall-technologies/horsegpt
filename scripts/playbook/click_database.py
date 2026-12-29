#!/usr/bin/env python3
"""The click tests' database, made once a run and started ready-made in every part (.github/workflows/web-ci.yml).
start starts the local Supabase. Given a file from save-data, it starts with that data, where every database file is
already applied. save-data stops the Supabase and keeps its data. save-images keeps the programs it runs on, without
large pieces that none of our database files or tests use, and only once a Supabase has started from them. Where the
folder CLICK_IMAGES holds none, Supabase fetches its own, as it does without this file.
Usage, from the folder web/: click_database.py start [data.tar.zst] | save-data data.tar.zst | save-images"""

import json
import os
import re
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

PROJECT = re.search(r'^project_id = "([\w-]+)"$', Path("supabase/config.toml").read_text(), re.M)[1]
VOLUMES = [f"supabase_{part}_{PROJECT}" for part in ("db", "storage")]
IMAGES = Path(os.environ["CLICK_IMAGES"])
NOT_USED = "studio,imgproxy,edge-runtime,logflare,vector,realtime,supavisor,mailpit"
LABELS = [f"--label={name}={PROJECT}" for name in ("com.supabase.cli.project", "com.docker.compose.project")]
UNUSED = ("kytea", "mecab", "postgis", "wrappers", "gdal", "sfcgal", "supabase-groonga", "proj", "pgrouting", "boost")
# Its ports lie where the system also takes ports for outgoing calls. One such call held 54322 and the start failed.
PORTS = "54320-54329"
KEPT_LAYERS = 2  # a kept image is one layer, and one more where a working folder is set
# What is left out of an image, by its short name. An image that isn't here is kept whole.
LEAVE_OUT = {
    # Postgres reads the .control file of every extension it could make, so those stay.
    "postgres": f"for part in {' '.join(UNUSED)}; do"
                " find /nix/store/*-$part-* -type f ! -name '*.control' -delete; done",
    "storage-api": "apk del --no-network g++ make python3"
                   " && rm -rf /root/.npm /root/.cache /usr/local/include /usr/local/lib/node_modules"
                   " && find /app/node_modules -type f -regex '.*\\.\\(map\\|ts\\|mts\\|cts\\|md\\)' -delete",
}


def short(image: str) -> str:
    """public.ecr.aws/supabase/postgres:17.1 is postgres."""
    return image.rsplit("/", 1)[-1].split(":")[0]


def run(*command: str, **more) -> str:
    return subprocess.run(command, check=True, text=True, stdout=subprocess.PIPE, **more).stdout


def volumes_folder() -> str:
    folders = {str(Path(run("docker", "volume", "inspect", "-f", "{{.Mountpoint}}", v).strip()).parents[1])
               for v in VOLUMES}
    return folders.pop()


def save_data(file: Path) -> None:
    run("supabase", "stop")  # a clean stop, so the files on disk are whole; the volumes stay
    run("sudo", "tar", "-C", volumes_folder(), "--zstd", "-cf", str(file), *VOLUMES)


def start(data: Path | None = None) -> None:
    begun = time.monotonic()

    def say(what: str) -> None:
        print(f"{time.monotonic() - begun:.1f} s: {what}", flush=True)

    run("sudo", "sysctl", "-qw", f"net.ipv4.ip_local_reserved_ports={PORTS}")  # before anything is fetched
    kept = sorted(IMAGES.glob("*.tar"))
    loads = [subprocess.Popen(["docker", "load", "-q", "-i", str(file)]) for file in kept]
    if data:
        for volume in VOLUMES:
            run("docker", "volume", "create", *LABELS, volume)
        run("sudo", "tar", "-C", volumes_folder(), "--zstd", "-xpf", str(data))
        say("the ready-made data is in place")
    if any([load.wait() for load in loads]):  # a list: wait for all of them
        sys.exit(f"the kept programs in {IMAGES} did not load")
    say(f"{len(kept)} files of kept programs loaded")
    done = subprocess.run(["supabase", "start", "-x", NOT_USED], stdout=subprocess.PIPE, text=True)
    if done.returncode:
        sys.exit(done.stdout)  # shown only here: when it works, it prints its keys
    say("Supabase is ready")


def recipe(image: str, config: dict, leave_out: str) -> str:
    """The same image in one layer, without the parts left out. Its settings have to be written out again."""
    lines = [f"FROM {image} AS whole", "USER root", f"RUN {leave_out}", "FROM scratch", "COPY --from=whole / /"]
    for name, value in (pair.split("=", 1) for pair in config.get("Env") or []):
        lines.append(f"ENV {name}={json.dumps(value).replace('$', chr(92) + '$')}")
    for word, key in (("WORKDIR", "WorkingDir"), ("USER", "User"), ("STOPSIGNAL", "StopSignal")):
        if config.get(key):
            lines.append(f"{word} {config[key]}")
    lines += [f"{word} {json.dumps(config[key])}" for word, key in (("ENTRYPOINT", "Entrypoint"), ("CMD", "Cmd"))
              if config.get(key)]
    return "\n".join(lines) + "\n"


def slim(image: str) -> None:
    config = json.loads(run("docker", "image", "inspect", "-f", "{{json .Config}}", image))
    text, file = recipe(image, config, LEAVE_OUT[short(image)]), f"{IMAGES / short(image)}.tar"
    packed = f"type=docker,name={image},dest={file},compression=uncompressed,force-compression=true"
    try:  # not packed inside, because the cache packs the whole folder and loading is then quicker
        run("docker", "build", "-q", "--output", packed, "-", input=text)
    except subprocess.CalledProcessError:  # an older image store can't write that; its own files are never packed
        run("docker", "build", "-q", "-t", image, "-", input=text)
        run("docker", "save", "-o", file, image)


def save_images() -> None:
    IMAGES.mkdir(parents=True)
    used = set(run("docker", "ps", f"--filter=label=com.supabase.cli.project={PROJECT}", "--format={{.Image}}").split())
    large = {image for image in used if short(image) in LEAVE_OUT}
    if {short(image) for image in large} != set(LEAVE_OUT):
        sys.exit(f"expected {', '.join(LEAVE_OUT)} among the running images: {', '.join(sorted(used))}")
    with ThreadPoolExecutor() as side_by_side:
        list(side_by_side.map(slim, sorted(large)))  # a list: it raises what went wrong
    run("docker", "save", "-o", str(IMAGES / "whole.tar"), *sorted(used - large))
    run("supabase", "stop", "--no-backup")
    run("docker", "image", "rm", "-f", *used)
    start()  # every database file is applied on the kept programs, or they are not kept
    for image in large:
        if int(run("docker", "image", "inspect", "-f", "{{len .RootFS.Layers}}", image)) > KEPT_LAYERS:
            sys.exit(f"Supabase fetched {image} again instead of using the kept one")


def main(args: list[str]) -> None:
    match args:
        case ["start"]:
            start()
        case ["start", data]:
            start(Path(data))
        case ["save-data", data]:
            save_data(Path(data))
        case ["save-images"]:
            save_images()
        case _:
            sys.exit(__doc__)


if __name__ == "__main__":
    main(sys.argv[1:])
