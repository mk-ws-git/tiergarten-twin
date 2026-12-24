"""Step 1c - official Berlin data: feature services (WFS) and height tiles (Atom)."""

import json
import shutil
from collections.abc import Sequence
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen

PAGE = 5000


def _request(
    base_url: str,
    service: str,
    feature_type: str,
    window: Sequence[float],
    start: int,
    sort_by: str = "pitid",
) -> dict:
    query = urlencode(
        {
            "service": "WFS",
            "version": "2.0.0",
            "request": "GetFeature",
            "typeNames": feature_type,
            "outputFormat": "application/json",
            "srsName": "EPSG:25833",
            "sortBy": sort_by,
            "bbox": ",".join(map(str, window)) + ",EPSG:25833",
            "count": PAGE,
            "startIndex": start,
        }
    )
    with urlopen(f"{base_url}{service}?{query}", timeout=120) as response:
        return json.load(response)


def download_features(cfg: dict, out_dir: Path, force: bool = False) -> None:
    """Download map layers from the city's feature service, page by page."""
    out_dir.mkdir(parents=True, exist_ok=True)
    for name, (service, feature_type, *sort_by) in cfg["layers"].items():
        target = out_dir / f"{name}.geojson"
        if target.exists() and not force:
            print(f"  {name}: already downloaded")
            continue
        first = _request(cfg["wfs_url"], service, feature_type, cfg["window"], 0, *sort_by)
        features, total = first["features"], first["numberMatched"]
        while len(features) < total:
            page = _request(
                cfg["wfs_url"], service, feature_type, cfg["window"], len(features), *sort_by
            )["features"]
            if not page:
                break
            features += page
        # A service may cut off long answers without an error, so compare the counts
        if len(features) != total or len({f["id"] for f in features}) != total:
            raise RuntimeError(f"{name}: server has {total} features, received {len(features)}")
        first["features"] = features
        first["downloaded"] = date.today().isoformat()
        target.write_text(json.dumps(first, ensure_ascii=False), encoding="utf-8")
        print(f"  {name}: {total} features")


def download_terrain(cfg: dict, out_dir: Path, force: bool = False) -> None:
    """Download the tiles of the city's terrain model."""
    out_dir.mkdir(parents=True, exist_ok=True)

    def one(tile: tuple[int, int]) -> None:
        x, y = tile
        target = out_dir / f"{x}_{y}.zip"
        if target.exists() and not force:
            return
        part = target.with_suffix(".part")
        with urlopen(cfg["url"].format(x=x, y=y), timeout=180) as response, part.open("wb") as out:
            shutil.copyfileobj(response, out)
        part.rename(target)  # a broken download never gets the final name

    tiles = [(x, y) for x in cfg["tiles_x"] for y in cfg["tiles_y"]]
    with ThreadPoolExecutor(6) as pool:
        list(pool.map(one, tiles))
    print(f"  terrain: {len(tiles)} tiles")
