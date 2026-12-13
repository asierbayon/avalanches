"""Cache Swiss elevation, buildings, base map, forest and register input for one region."""

import subprocess
from concurrent.futures import ThreadPoolExecutor
from contextlib import ExitStack
from pathlib import Path

import numpy as np
import rasterio
import requests
from pyproj import Transformer
from rasterio.windows import from_bounds
from region import region

source, target, bounds = region(expansion=True)
west, south, east, north = bounds
directory = source / target.name
directory.mkdir(parents=True, exist_ok=True)


def download(item):
    filename, url = item
    path = directory / filename
    if path.exists():
        return
    temp = path.with_suffix(path.suffix + ".part")
    subprocess.run(
        ["curl", "-fsSL", "--compressed", "--retry", "3", "-o", temp, url], check=True
    )
    temp.rename(path)


def tiles(layer, suffix):
    coords = Transformer.from_crs(2056, 4326, always_xy=True).transform_bounds(*bounds)
    bbox = ",".join(map(str, coords))
    url = f"https://data.geo.admin.ch/api/stac/v0.9/collections/ch.swisstopo.{layer}/items?bbox={bbox}&limit=100"
    chosen = {}
    while url:
        response = requests.get(url, timeout=60)
        response.raise_for_status()
        data = response.json()
        for feature in data["features"]:
            tile = feature["id"].split("_")[-1]
            if "-" not in tile:
                continue  # National releases
            if layer == "swissalti3d":
                e, n = map(int, tile.split("-"))
                if not (west <= e * 1000 < east and south <= n * 1000 < north):
                    continue
            for name, asset in feature["assets"].items():
                if name.endswith(suffix):
                    # Tile filenames include the release year before the coordinates.
                    chosen[tile] = max(chosen.get(tile, ""), asset["href"])
        url = next(
            (link["href"] for link in data["links"] if link["rel"] == "next"), None
        )
    for url in chosen.values():
        yield Path(url).name, url


def inputs():
    yield from tiles("swissbuildings3d_3_0", ".gdb.zip")
    yield from tiles("swissalti3d", "_2_2056_5728.tif")
    span = 40075016.68557849 / 16384
    left, bottom, right, top = Transformer.from_crs(
        2056, 3857, always_xy=True
    ).transform_bounds(*bounds)
    for u in range(int(8192 + left / span), int(8192 + right / span) + 1):
        for v in range(int(8192 - top / span), int(8192 - bottom / span) + 1):
            yield (
                f"{u}-{v}.pbf",
                f"https://vectortiles.geo.admin.ch/tiles/ch.swisstopo.base.vt/v1.0.0/14/{u}/{v}.pbf",
            )
    wfs = "https://geodienste.ch/db/naturereigniskataster_v1_0_0/deu?SERVICE=WFS&VERSION=1.1.0&REQUEST=GetFeature&OUTPUTFORMAT=geojson"
    for layer, filename, pad in [
        ("prozessraum_lawine", "av.json", 0),
        ("basisinformationen", "wide.json", 10000),
    ]:
        box = f"{west - pad},{south - pad},{east + pad},{north + pad}"
        yield filename, f"{wfs}&TYPENAME={layer}&BBOX={box},EPSG:2056"


def canopy():
    layer = "landesforstinventar-vegetationshoehenmodell_lidar"
    # The national rasters only contain returns for that year's flight areas.
    years = (2017, 2018) if target.name == "walensee" else (2020,)
    with (
        rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", GDAL_HTTP_MAX_RETRY="3"),
        ExitStack() as stack,
    ):
        rasters = []
        for year in years:
            url = f"https://data.geo.admin.ch/ch.bafu.{layer}/{layer}_{year}/{layer}_{year}_2056.tif"
            rasters.append(stack.enter_context(rasterio.open(url)))
        for i in range(10):
            path = directory / f"forest{i}.npy"
            if path.exists():
                continue
            top = north - 2000 * i
            heights = np.zeros((2000, 20000), dtype="uint8")
            for raster in rasters:
                window = from_bounds(west, top - 2000, east, top, raster.transform)
                samples = raster.read(1, out_shape=heights.shape, window=window)
                # Prefer newer coverage and retain older samples in no-data gaps.
                np.copyto(heights, np.rint(samples).clip(0, 255).astype("uint8"), where=samples >= 0)
            np.save(path, heights)


with ThreadPoolExecutor(8) as pool:
    list(pool.map(download, inputs()))
canopy()
