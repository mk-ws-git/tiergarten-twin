"""Old photographs taken on the ground, and where the photographer stood.

A photo shows known things (the columns of the Brandenburg Gate, the corners of the Reichstag) at
measured spots of the picture. Only one position, direction and lens puts all of them there at
once, and least squares finds it. Where a photo shows too few of them, usual values for a camera of
its time fill in, and the result says so.
"""

import json
import time
from pathlib import Path
from urllib.parse import quote
from urllib.request import Request, urlopen

import numpy as np
import yaml
from PIL import Image
from pyproj import Transformer
from scipy.optimize import least_squares

from . import settings

KEYS = ("x", "y", "eye", "heading", "slope", "fov", "side", "roll")
STEPS = (
    30.0,
    30.0,
    1.0,
    10.0,
    0.1,
    10.0,
    0.1,
    5.0,
)  # typical size of a change, so that all weigh alike
READING = 0.003  # a spot is read to about 0.3 % of the picture's width


def load() -> dict:
    """Read the list of old photographs and their known points."""
    return yaml.safe_load((settings.ROOT / "pipeline" / "photos.yaml").read_text(encoding="utf-8"))


def place(frame: dict, spot: list) -> list:
    """Turn a building's own metres (x along its front, y away from it) into the scene's metres."""
    turn = np.deg2rad(frame["turn"])
    x, y, z = spot
    return [
        frame["at"][0] + x * np.cos(turn) - y * np.sin(turn),
        frame["at"][1] + x * np.sin(turn) + y * np.cos(turn),
        z,
    ]


def project(camera: np.ndarray, world: np.ndarray, tilted: bool, shape: float) -> np.ndarray:
    """Return where points appear.

    Shares of the picture's width, from its upper left corner. `shape` is height by width.

    A camera on a stand keeps its back upright and shifts the lens to look up (slope = shift, in
    picture widths). A camera held in the hands is tilted (slope = tangent of the angle). `side` is
    how far the middle of the lens lies beside the middle of the picture, for a photo that somebody
    cut, and `roll` how many degrees the camera leaned to the right.
    """
    x, y, eye, heading, slope, fov, side, roll = camera
    turn, tilt = np.deg2rad(heading), np.arctan(slope) if tilted else 0.0
    east, north, up = (world - [x, y, eye]).T
    right = east * np.cos(turn) - north * np.sin(turn)
    ahead = east * np.sin(turn) + north * np.cos(turn)
    depth = np.maximum(ahead * np.cos(tilt) + up * np.sin(tilt), 0.1)
    above = up * np.cos(tilt) - ahead * np.sin(tilt)
    focal = 0.5 / np.tan(np.deg2rad(fov) / 2)
    across, upwards = focal * right / depth, focal * above / depth
    c, s = np.cos(np.deg2rad(roll)), np.sin(np.deg2rad(roll))
    return np.c_[
        0.5 + side + across * c - upwards * s,
        shape / 2 - across * s - upwards * c + (0 if tilted else slope),
    ]


def solve(photo: dict, frames: dict, shape: float) -> dict:
    """Return the camera that puts every known point where the photo shows it."""
    names = [(f, p) for f in photo["points"] for p in photo["points"][f]]
    world = np.array([place(frames[f], [p[0], p[1], p[2] or 0]) for f, p in names], float)
    left, top, right, bottom = photo.get("crop", [0, 0, 100, 100])

    def share(value: float | None, start: float, end: float) -> float:
        return np.nan if value is None else (value - start) / (end - start)

    seen = np.array(
        [[share(p[3], left, right), share(p[4], top, bottom) * shape] for _, p in names], float
    )
    # Value and spread: what is known without the photo, such as the height
    # of a standing person's eyes
    usual = {"side": [0, 1e-4], "roll": [0, 1e-3]} | photo["usual"]
    start = np.array(
        [photo["start"][k] if k in photo["start"] else usual[k][0] for k in KEYS], float
    )
    tilted = photo["camera"] == "tilted"

    def misfit(step: np.ndarray) -> np.ndarray:
        camera = start + step * STEPS
        off = (project(camera, world, tilted, shape) - seen) / READING
        beliefs = [(camera[KEYS.index(k)] - v) / spread for k, (v, spread) in usual.items()]
        return np.r_[off[~np.isnan(off)], beliefs]

    found = least_squares(misfit, np.zeros(len(KEYS)), x_scale="jac", max_nfev=2000)
    camera = start + found.x * STEPS
    off = project(camera, world, tilted, shape) - seen
    off = off[~np.isnan(off)]
    # How far the camera could move before the points stop fitting, given how well they fit now
    loose = max(1.0, np.sqrt(np.mean(off**2)) / READING)
    spread = np.linalg.pinv(found.jac.T @ found.jac) * np.outer(STEPS, STEPS) * loose**2
    along = np.sqrt(np.linalg.eigvalsh(spread[:2, :2]).max())
    return {k: float(v) for k, v in zip(KEYS, camera)} | {
        "tilted": tilted,
        "misfit_pct": round(100 * float(np.sqrt(np.mean(off**2))), 2),
        "within_m": float(2 * along),
        "points": len(names),
    }


def download(cfg: dict, raw: Path, force: bool = False) -> None:
    """Download the photographs."""
    raw.mkdir(parents=True, exist_ok=True)
    wanted = [(p["id"], p) for p in cfg["photos"]] + list(cfg["todays"].items())
    for name, photo in wanted:
        target = raw / f"{name}.jpg"
        if target.exists() and not force:
            continue
        with urlopen(
            Request(photo["file"], headers={"User-Agent": "TiergartenMapPrototype/0.1"}),
            timeout=60,
        ) as response:
            target.write_bytes(response.read())
        time.sleep(2)  # Wikimedia refuses quick repeated requests
    print(f"  photos: {len(wanted)} pictures")


def shrink(source: Path, target: Path, width: int, crop: list | None) -> tuple[int, int]:
    """Cuts off the archive's caption strip or a white rim, and saves at a size for the web."""
    with Image.open(source) as picture:
        picture = picture.convert("RGB")
        if crop:
            w, h = picture.size
            left, top, right, bottom = crop
            picture = picture.crop(
                (
                    round(w * left / 100),
                    round(h * top / 100),
                    round(w * right / 100),
                    round(h * bottom / 100),
                )
            )
        if picture.width > width:
            picture = picture.resize(
                (width, round(picture.height * width / picture.width)), Image.LANCZOS
            )
        picture.save(target, quality=80, progressive=True)
        return picture.size


def credit(photo: dict) -> dict:
    """Return author, licence and source of a photograph."""
    page = "https://commons.wikimedia.org/wiki/File:" + quote(
        photo["name"].replace(" ", "_"), safe=",()-_."
    )
    return {
        "author": photo["author"],
        "licence": photo["licence"],
        "licence_url": photo.get("licence_url"),
        "source": page,
    }


def build(cfg: dict, raw: Path, web_data: Path, origin: tuple[float, float]) -> None:
    """Work out where each photograph was taken and write all of them."""
    out = web_data / "photos"
    out.mkdir(parents=True, exist_ok=True)
    to_web = Transformer.from_crs("EPSG:25833", "EPSG:4326", always_xy=True)

    def lonlat(x: float, y: float) -> list[float]:
        return [round(v, 6) for v in to_web.transform(origin[0] + x, origin[1] + y)]

    photos = []
    for photo in cfg["photos"]:
        width, height = shrink(
            raw / f"{photo['id']}.jpg", out / f"{photo['id']}.jpg", 1280, photo.get("crop")
        )
        shrink(out / f"{photo['id']}.jpg", out / f"{photo['id']}_small.jpg", 240, None)
        camera = solve(photo, cfg["frames"], height / width)
        within = camera.pop("within_m")
        rounded = max(photo.get("at_least_m", 1), within)
        step = 1 if rounded < 10 else 5 if rounded < 60 else 10
        entry = (
            {
                k: photo[k]
                for k in (
                    "id",
                    "title",
                    "year",
                    "date",
                    "shows",
                    "changed",
                    "basis",
                    "how",
                    "season",
                )
            }
            | credit(photo)
            | {
                "cropped": "crop" in photo,
                "size": [width, height],
                "camera": {
                    k: round(v, 4) if isinstance(v, float) else v for k, v in camera.items()
                },
                "within_m": int(np.ceil(rounded / step) * step),
                "from": lonlat(camera["x"], camera["y"]),
                "of": lonlat(*photo["of"]),
            }
        )
        if "today" in photo:
            entry["today"] = photo["today"]
        photos.append(entry)
        print(
            f"  {photo['id']}: misfit {camera['misfit_pct']} % of the width, "
            f"within {within:.1f} m",
            {k: round(camera[k], 2) for k in KEYS},
        )
    todays = {}
    for name, photo in cfg["todays"].items():
        size = shrink(raw / f"{name}.jpg", out / f"{name}.jpg", 1280, None)
        todays[name] = credit(photo) | {
            "date": photo["date"],
            "note": photo["note"],
            "size": list(size),
        }
    (out / "photos.json").write_text(
        json.dumps({"photos": photos, "todays": todays}, ensure_ascii=False, indent=1),
        encoding="utf-8",
    )


def run(cfg: dict, force: bool = False) -> None:
    """Redo the old photographs."""
    photos = load()
    download(photos, settings.RAW / "photos", force)
    build(photos, settings.RAW / "photos", settings.WEB_DATA, tuple(cfg["scene"]["origin"]))
