import json

import numpy as np
import pytest

from tiergarten import photos, settings

FRAMES = {"house": {"at": [100, 200], "turn": 30}}
CORNERS = [
    [-10, 0, 0],
    [10, 0, 0],
    [-10, 0, 20],
    [10, 0, 20],
    [-10, -30, 20],
    [10, -30, 20],
    [0, -10, 25],
]


def picture(camera: list, tilted: bool, shape: float) -> dict:
    """A photo of the house whose camera is known."""
    world = np.array([photos.place(FRAMES["house"], c) for c in CORNERS])
    seen = photos.project(np.array(camera, float), world, tilted, shape)
    return {
        "points": {"house": [[*c, 100 * u, 100 * v / shape] for c, (u, v) in zip(CORNERS, seen)]}
    }


@pytest.mark.parametrize("tilted", [False, True])
def test_the_camera_of_a_known_picture_is_found_again(tilted: bool) -> None:
    x, y, _ = photos.place(FRAMES["house"], [15, 60, 0])
    true = [x, y, 1.7, 160, 0.12, 50, 0, 0]
    photo = picture(true, tilted, 0.7) | {
        "camera": "tilted" if tilted else "upright",
        "usual": {"eye": [1.6, 1], "fov": [45, 20]},
        "start": {"x": x + 15, "y": y - 12, "heading": 150, "slope": 0},
    }
    found = photos.solve(photo, FRAMES, 0.7)
    assert found["x"] == pytest.approx(x, abs=0.5) and found["y"] == pytest.approx(y, abs=0.5)
    assert found["heading"] == pytest.approx(160, abs=0.2) and found["misfit_pct"] < 0.05


def test_every_photo_has_credit_licence_and_enough_known_points() -> None:
    cfg = photos.load()
    free = ("Public domain", "CC0", "CC BY")
    for photo in [*cfg["photos"], *cfg["todays"].values()]:
        assert (
            photo["author"]
            and photo["licence"].startswith(free)
            and photo["file"].startswith("https://")
        )
        assert "NC" not in photo["licence"] and "ND" not in photo["licence"]
        assert photo["licence"] == "Public domain" or photo["licence_url"].startswith("https://")
    for photo in cfg["photos"]:
        assert set(photo["points"]) <= set(cfg["frames"])
        assert photo["basis"] in ("solved", "estimated")
        readings = sum(
            v is not None for spots in photo["points"].values() for p in spots for v in p[3:]
        )
        assert photo["basis"] == "estimated" or readings >= 7, photo["id"]
        assert photo.get("today") is None or photo["today"] in cfg["todays"]


def test_the_view_from_the_victory_column_lands_where_the_column_stood() -> None:
    """Check the method: nothing about the column went into this photo's solution."""
    cfg = photos.load()
    photo = json.loads((settings.WEB_DATA / "photos" / "photos.json").read_text(encoding="utf-8"))[
        "photos"
    ]
    camera = next(p for p in photo if p["id"] == "y1900")["camera"]
    column = cfg["frames"]["old_column"]["at"]
    assert np.hypot(camera["x"] - column[0], camera["y"] - column[1]) < 6


def test_the_published_cameras_match_the_readings() -> None:
    cfg = photos.load()
    published = {
        p["id"]: p
        for p in json.loads(
            (settings.WEB_DATA / "photos" / "photos.json").read_text(encoding="utf-8")
        )["photos"]
    }
    assert list(published) == [p["id"] for p in cfg["photos"]]
    for photo in cfg["photos"]:
        width, height = published[photo["id"]]["size"]
        found = photos.solve(photo, cfg["frames"], height / width)
        assert found["misfit_pct"] <= (0.5 if photo["basis"] == "solved" else 1)
        assert found["x"] == pytest.approx(published[photo["id"]]["camera"]["x"], abs=0.1)
