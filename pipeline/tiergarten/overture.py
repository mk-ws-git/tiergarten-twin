"""Step 1a - download OpenStreetMap features from the Overture Maps release.

Overture publishes OpenStreetMap as GeoParquet on a public S3 bucket. The files
cover the whole planet, but each one stores the bounding box of every block of
rows in its footer. We read the footers first and download only the blocks that
touch our study window: a few MB instead of hundreds of GB.
"""

import json
import re
from collections.abc import Sequence
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from pathlib import Path
from urllib.parse import quote
from urllib.request import urlopen

import fsspec
import pyarrow as pa
import pyarrow.compute as pc
import pyarrow.parquet as pq


def _list_files(base_url: str, prefix: str) -> list[str]:
    keys, token = [], ""
    while True:
        url = f"{base_url}?list-type=2&prefix={prefix}{token}"
        xml = urlopen(url, timeout=60).read().decode()
        keys += re.findall(r"<Key>([^<]+\.parquet)</Key>", xml)
        more = re.search(r"<NextContinuationToken>([^<]+)<", xml)
        if not more:
            return keys
        token = "&continuation-token=" + quote(more.group(1), safe="")


def _read_window(
    fs: fsspec.AbstractFileSystem, url: str, bbox: Sequence[float]
) -> pa.Table | None:
    west, south, east, north = bbox
    with fs.open(url) as handle:
        parquet = pq.ParquetFile(handle)
        meta = parquet.metadata
        column = {meta.schema.column(i).path: i for i in range(len(meta.schema))}
        groups = []
        for g in range(meta.num_row_groups):
            stats = {
                k: meta.row_group(g).column(column[f"bbox.{k}"]).statistics
                for k in ("xmin", "xmax", "ymin", "ymax")
            }
            if (
                stats["xmin"].min <= east
                and stats["xmax"].max >= west
                and stats["ymin"].min <= north
                and stats["ymax"].max >= south
            ):
                groups.append(g)
        if not groups:
            return None
        table = parquet.read_row_groups(groups)
    box = table["bbox"].combine_chunks()
    inside = pc.and_(
        pc.and_(pc.less_equal(box.field("xmin"), east), pc.greater_equal(box.field("xmax"), west)),
        pc.and_(
            pc.less_equal(box.field("ymin"), north), pc.greater_equal(box.field("ymax"), south)
        ),
    )
    table = table.filter(inside)
    return table if len(table) else None


def download(cfg: dict, bbox: Sequence[float], out_dir: Path, force: bool = False) -> None:
    """Download the wanted layers for the study area."""
    out_dir = out_dir / cfg["release"]
    out_dir.mkdir(parents=True, exist_ok=True)
    # trust_env lets the download work behind a company proxy
    fs = fsspec.filesystem("https", client_kwargs={"trust_env": True}, block_size=2**20)
    for name, (theme, kind) in cfg["layers"].items():
        target = out_dir / f"{name}.parquet"
        if target.exists() and not force:
            print(f"  {name}: already downloaded")
            continue
        prefix = f"release/{cfg['release']}/theme={theme}/type={kind}/"
        files = _list_files(cfg["base_url"], prefix)
        with ThreadPoolExecutor(12) as pool:
            parts = pool.map(lambda key: _read_window(fs, cfg["base_url"] + key, bbox), files)
            tables = [t for t in parts if t is not None]
        if not tables:
            raise RuntimeError(f"No {name} features found in {bbox}")
        table = pa.concat_tables(tables)
        pq.write_table(table, target)
        target.with_suffix(".json").write_text(
            json.dumps(
                {
                    "source": cfg["base_url"] + prefix,
                    "bbox": bbox,
                    "features": len(table),
                    "licence": cfg["licence"],
                    "downloaded": date.today().isoformat(),
                },
                indent=2,
            )
        )
        print(f"  {name}: {len(table)} features")
