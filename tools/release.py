"""Package the offline and static editions in a fresh output directory."""
import argparse
import hashlib
import json
import re
import shutil
import subprocess
import tempfile
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZIP_STORED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
NAME = "Kings-of-the-Ages"
NOTICES = ["LICENSE", "NOTICE", "assets/fonts/CINZEL-LICENSE.txt", "assets/fonts/SOURCE-LICENSE.txt"]
LESSONS = ["examples/Gatewatch.json", "examples/Twin-Bridges.json", "examples/Gate-Breach.json"]
SERVER = ["tools/" + name for name in (
    "simulation.json", "room.cjs", "room-store.cjs", "web-files.cjs",
    "runtime.cjs", "social.cjs", "attack-plans.cjs",
)]


def package(target, entries):
    # Stable paths, timestamps and executable bits on all build machines.
    with ZipFile(target, "x") as archive:
        for name, path in sorted(entries.items()):
            if path.is_symlink() or not path.is_file():
                raise ValueError(f"Expected a file for {name}")
            item = ZipInfo(name)
            item.create_system = 3
            item.external_attr = (0o100755 if name.endswith(".command") else 0o100644) << 16
            item.compress_type = ZIP_STORED if path.suffix in {".mp3", ".mp4", ".br", ".gz", ".bin"} else ZIP_DEFLATED
            with path.open("rb") as source, archive.open(item, "w") as output:
                shutil.copyfileobj(source, output, 1024 * 1024)
    with ZipFile(target) as archive:
        if archive.testzip() or sorted(archive.namelist()) != sorted(entries):
            raise ValueError(f"Invalid package {target.name}")


def build(output):
    if output.exists() and (not output.is_dir() or any(output.iterdir())):
        raise ValueError("Choose a new or empty output directory.")
    output.parent.mkdir(parents=True, exist_ok=True)
    version = subprocess.check_output(
        ["node", "-p", "require('./tools/runtime.cjs').release"], text=True, cwd=ROOT
    ).strip()
    if not re.fullmatch(r"\d+\.\d+(?:\.\d+)?", version):
        raise ValueError("Check the game version.")
    modules = json.loads((ROOT / "tools/simulation.json").read_text(encoding="utf-8"))
    if not all(re.fullmatch(r"[a-z0-9-]+", name) for name in modules):
        raise ValueError("Check the simulation module list.")
    with tempfile.TemporaryDirectory(dir=output.parent) as work:
        staging = Path(work)
        single = staging / f"{NAME}-v{version}.html"
        players = staging / f"{NAME}-v{version}.zip"
        site = staging / f"{NAME}-Web-v{version}.zip"
        web = staging / "static-site"
        for tool, destination in [("pack", single), ("web", web)]:
            subprocess.run(["node", f"tools/{tool}.cjs", str(destination)], cwd=ROOT, check=True)
        for page in [single, web / "index.html"]:
            with page.open("rb") as data:
                data.seek(max(0, page.stat().st_size - 32768))
                tail = data.read()
            for file in NOTICES:
                content = (ROOT / file).read_text(encoding="utf-8").rstrip()
                if content.replace("&", "&amp;").replace("<", "&lt;").encode() not in tail:
                    raise ValueError(f"Missing {file} in {page.name}")
        # Package only the current game and the local room's runtime dependencies.
        selected = NOTICES + LESSONS + SERVER + ["PLAY.md", "favicon.ico", "KOTA-LAN.command"]
        selected += [f"src/{name}.js" for name in modules]
        bundle = {f"{NAME}/{name}": ROOT / name for name in selected}
        bundle[f"{NAME}/{NAME}.html"] = single
        package(players, bundle)
        static = {p.relative_to(web).as_posix(): p for p in web.rglob("*") if p.is_file()}
        package(site, static)
        with ZipFile(players) as archive:
            archive.extractall(staging / "check")
        subprocess.run(["node", "tests/packaged-room.cjs", str(staging / "check" / NAME)],
                       cwd=ROOT, check=True)
        output.mkdir(exist_ok=True)
        for path in [single, players, site]:
            path.rename(output / path.name)
        with (output / "SHA256SUMS").open("x", encoding="ascii") as manifest:
            for path in sorted(output.iterdir()):
                if path.name != "SHA256SUMS":
                    manifest.write(f"{hashlib.sha256(path.read_bytes()).hexdigest()}  {path.name}\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    build(parser.parse_args().output.resolve())
