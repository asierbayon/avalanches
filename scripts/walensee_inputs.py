"""Build 10 m Walensee model inputs with a 3 km margin around the map.

Run with Python, NumPy, rasterio and curl. Pass the atlas rebuild scratch
directory and an output directory. Existing elevation tiles are reused.
"""

import argparse
import subprocess
from concurrent.futures import ThreadPoolExecutor
from contextlib import ExitStack
from pathlib import Path

import numpy as np
import rasterio
from rasterio.transform import from_origin
from rasterio.windows import from_bounds

from region import ORIGINS

WEST = ORIGINS["walensee"][0] - 3000
NORTH = ORIGINS["walensee"][1] + 3000
SIZE = 2600  # 26 km at 10 m
HOST = "https://data.geo.admin.ch"


def elevation(scratch):
    directory = scratch / "walensee-margin"
    directory.mkdir(parents=True, exist_ok=True)

    def tile(ij):
        i, j = ij
        west, north = WEST + 1000 * j, NORTH - 1000 * i
        key = f"swissalti3d_2026_{west // 1000}-{north // 1000 - 1}"
        path = directory / f"{key}_2_2056_5728.tif"
        cached = scratch / "walensee" / path.name
        if cached.exists():
            path = cached
        if not path.exists():
            url = f"{HOST}/ch.swisstopo.swissalti3d/{key}/{path.name}"
            temp = path.with_suffix(".part")
            subprocess.run(["curl", "-fsSL", "--retry", "3", "-o", temp, url], check=True)
            temp.rename(path)
        return i, j, west, north, path

    grid = np.empty((SIZE, SIZE), dtype=np.float32)
    tiles = range(SIZE // 100)
    with ThreadPoolExecutor(8) as pool, rasterio.Env():
        for i, j, west, north, path in pool.map(tile, ((i, j) for i in tiles for j in tiles)):
            with rasterio.open(path) as src:
                if src.crs != "EPSG:2056" or src.transform != from_origin(west, north, 2, 2):
                    raise ValueError(f"Misaligned elevation tile {path}")
                data = src.read(1)
            if data.shape != (500, 500) or not np.all((data > 0) & (data < 5000)):
                raise ValueError(f"Invalid elevation tile {path}")
            grid[100*i:100*i+100, 100*j:100*j+100] = data.reshape(100, 5, 100, 5).mean((1, 3))
    return grid


def canopy(scratch):
    layer = "landesforstinventar-vegetationshoehenmodell_lidar"
    cover = np.empty((SIZE, SIZE), dtype=np.uint8)
    missing = 0
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", GDAL_HTTP_MAX_RETRY="3"), ExitStack() as stack:
        rasters = []
        for year in (2017, 2018):
            path = scratch / f"{layer}_{year}_2056.tif"
            url = f"{HOST}/ch.bafu.{layer}/{layer}_{year}/{path.name}"
            src = stack.enter_context(rasterio.open(path if path.exists() else url))
            if src.crs != "EPSG:2056" or src.res != (0.5, 0.5) or 2 not in src.overviews(1):
                raise ValueError(f"Unexpected vegetation model {year}")
            rasters.append(src)

        # Count 1 m canopy samples above 5 m per 10 × 10 m cell. Use the
        # latest valid sample in overlapping flight strips. Gaps count as open.
        for row in range(0, SIZE, 100):
            top = NORTH - 10 * row
            heights = np.full((1000, SIZE * 10), -1, dtype=np.float32)
            for src in rasters:
                window = from_bounds(WEST, top - 1000, WEST + SIZE * 10, top, src.transform)
                samples = src.read(1, window=window, out_shape=heights.shape)
                np.copyto(heights, samples, where=samples >= 0)
            missing += np.count_nonzero(heights < 0)
            cover[row:row+100] = (heights > 5).reshape(100, 10, SIZE, 10).sum((1, 3))
    print(f"Missing canopy samples: {missing:,} ({missing / (SIZE*10)**2:.3%})")
    return cover


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("scratch", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    np.save(args.output / "dem.npy", elevation(args.scratch))
    np.save(args.output / "canopy.npy", canopy(args.scratch))
