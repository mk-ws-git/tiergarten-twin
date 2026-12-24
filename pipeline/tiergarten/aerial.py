"""Berlin's aerial photo of summer 2025, fetched for the park as three pictures side by side."""

from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen

from rasterio.warp import transform_bounds


def pictures(cfg: dict) -> list[dict]:
    """Divide the aerial photo into pictures, with the corners of each."""
    west, south, east, north = transform_bounds("EPSG:4326", "EPSG:3857", *cfg["bbox"])
    width = (east - west) / cfg["pictures"]
    result = []
    for i in range(cfg["pictures"]):
        box = (west + i * width, south, west + (i + 1) * width, north)
        w, s, e, n = transform_bounds("EPSG:3857", "EPSG:4326", *box)
        result.append(
            {"file": f"aerial_{i}.jpg", "box": box, "corners": [[w, n], [e, n], [e, s], [w, s]]}
        )
    return result


def download(cfg: dict, out_dir: Path, force: bool = False) -> None:
    """Download the aerial photo in pictures side by side."""
    out_dir.mkdir(parents=True, exist_ok=True)

    def one(picture: dict) -> None:
        target = out_dir / picture["file"]
        if target.exists() and not force:
            return
        west, south, east, north = picture["box"]
        height = round(cfg["width_px"] * (north - south) / (east - west))
        query = urlencode(
            {
                "service": "WMS",
                "version": "1.3.0",
                "request": "GetMap",
                "layers": cfg["layer"],
                "styles": "",
                "crs": "EPSG:3857",
                "bbox": f"{west},{south},{east},{north}",
                "width": cfg["width_px"],
                "height": height,
                "format": "image/jpeg",
            }
        )
        with urlopen(f"{cfg['wms_url']}?{query}", timeout=180) as response:
            body = response.read()
        if not body.startswith(b"\xff\xd8"):  # the service reports errors as text
            raise RuntimeError(f"Aerial photo: {body[:200]!r}")
        target.write_bytes(body)

    with ThreadPoolExecutor(3) as pool:
        list(pool.map(one, pictures(cfg)))
    print(f"  aerial photo: {cfg['pictures']} pictures")
