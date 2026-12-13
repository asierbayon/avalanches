"""Build the experimental Walensee release and flow masks. See regions.md."""

import argparse
import configparser
import gzip
import json
import multiprocessing
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
import rasterio
from osgeo import gdal
from rasterio.features import rasterize
from rasterio.transform import from_origin

from autoates.comAutoATES import pra
from autoates.comAutoATES.pra import praCore, praUtils
from avaframe.com4FlowPy.flowCoreNumba import calculationNumba
from walensee_inputs import NORTH, SIZE, WEST

CONFIG = configparser.ConfigParser(interpolation=None)
CONFIG.read(Path(pra.__file__).parents[1] / "autoATESCfg.ini")
CELL = 10
MARGIN = 3000 // CELL
CORE = np.s_[MARGIN:-MARGIN, MARGIN:-MARGIN]


def raster(folder, name, low, high):
    grid = np.load(folder / f"{name}.npy")
    if grid.shape != (SIZE, SIZE) or not np.all((grid >= low) & (grid <= high)):
        raise ValueError(f"Unexpected {name} values or extent")
    path = folder / f"{name}.tif"
    with rasterio.open(path, "w", driver="GTiff", width=SIZE, height=SIZE, count=1,
                       dtype="float32", crs="EPSG:2056", nodata=-9999,
                       transform=from_origin(WEST, NORTH, CELL, CELL)) as dst:
        dst.write(grid, 1)
    return path


def read(path):
    with rasterio.open(path) as src:
        return src.read(1)


def runout(task):
    folder, scenario, part, workers = task
    # Split only the starting cells. Every flow runs on the entire buffered DEM.
    starts = read(folder / f"{scenario}.tif")
    starts[np.arange(SIZE) % workers != part] = 0
    fp = CONFIG["FlowPy"]
    forest = dict(
        forestModule=fp["forest_module"],
        forestInteraction=fp.getboolean("forest_interaction"),
        maxAddedFriction=fp.getfloat("max_added_friction"),
        minAddedFriction=fp.getfloat("min_added_friction"),
        velThForFriction=fp.getfloat("vel_th_for_friction"),
        maxDetrainment=fp.getfloat("max_detrainment"),
        minDetrainment=fp.getfloat("min_detrainment"),
        velThForDetrain=fp.getfloat("vel_th_for_detrainment"),
        fFrLayerType=fp["f_fr_layer_type"],
        skipForestDist=fp.getfloat("skip_forest_dist"),
    )
    # Call the same com4FlowPy kernel as the workshop runner. No infrastructure,
    # variable parameter grids, legacy flux distribution or preview mode.
    fixed = dict(varUmaxBool=False, varUmaxArray=None, varAlphaBool=False,
                 varAlphaArray=None, varExponentBool=False, varExponentArray=None)
    outputs = calculationNumba([
        read(folder / "dem.tif"), None, starts, fp.getfloat(f"{scenario}_alpha"),
        fp.getfloat("exponent"), fp.getfloat("flux_threshold"), fp.getfloat("max_z"),
        -9999, CELL, False, True, fixed, False, False, read(folder / "forest.tif"), forest,
    ])
    return outputs[2][CORE] > 0  # cellCounts


def build(folder, workers):
    gdal.UseExceptions()
    dem = raster(folder, "dem", 1, 5000)
    canopy = raster(folder, "canopy", 0, 100)
    slope, wind = folder / "slope.tif", folder / "wind.tif"
    praUtils.calculate_slope(dem, slope)
    praUtils.compute_windshelter(dem, wind, praCore.get_scenario_params("frequent", CONFIG))
    praUtils.scale_forest(canopy, folder / "forest.tif")
    return simulate(folder, workers)


def simulate(folder, workers):
    slope, wind, canopy = (folder / f"{name}.tif" for name in ("slope", "wind", "canopy"))
    # The wind raster has a six-cell NoData frame outside the crop. Raising
    # this sentinel to the membership exponent can overflow to infinity in
    # float32. The resulting membership is zero. Reject gaps in the map.
    shelter = read(wind)[CORE]
    if not np.all(np.abs(shelter) <= np.pi / 2):
        raise ValueError("Missing or invalid wind shelter over the map")
    # Both scenarios use the same slope, wind shelter and forest rasters.
    masks = bytearray()
    with ProcessPoolExecutor(workers, mp_context=multiprocessing.get_context("spawn")) as pool:
        for scenario in ("frequent", "extreme"):
            params = praCore.get_scenario_params(scenario, CONFIG)
            binary, release = folder / "binary.tif", folder / f"{scenario}.tif"
            praUtils.apply_fuzzy_logic(slope, wind, canopy, folder / "pra.tif", binary, params)
            praUtils.sieve_pra(binary, release, params["sieve_filter_m2"])
            start = read(release)[CORE] == 1
            print(scenario, "release cells:", start.sum(), flush=True)
            flow = np.zeros_like(start)
            for result in pool.map(runout, [(folder, scenario, i, workers) for i in range(workers)]):
                flow |= result
            if not np.all(flow[start]):
                raise ValueError("Flow model missed release cells")
            flow &= ~start
            print(scenario, "flow cells:", flow.sum(), flush=True)
            if not start.any() or not flow.any():
                raise ValueError("Empty terrain class")
            masks.extend((np.stack((start, flow), axis=-1).astype(np.uint8) * 255).tobytes())
    return masks


def encode(masks, target):
    # The slope operator samples neighbours. At cliffs beside Walensee it can
    # assign a steep slope to open water. Clip the display only, after routing.
    ways = json.loads(gzip.decompress((target / "ways.bin").read_bytes()))
    polygons = (
        {"type": "Polygon", "coordinates": [list(zip(p[::2], p[1::2]))]}
        for kind, p in ways if kind == "water" and len(p) >= 6
    )
    size = SIZE - 2 * MARGIN
    water = rasterize(polygons, out_shape=(size, size), transform=from_origin(0, 0, CELL, -CELL))
    grids = np.frombuffer(masks, dtype=np.uint8).reshape(2, size, size, 2)
    grids[:, water > 0, :] = 0
    # Each channel is either 0 or 255. Blocks are typical then infrequent.
    return gzip.compress(grids.tobytes(), mtime=0)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    parser.add_argument("--workers", type=int, default=4)
    args = parser.parse_args()
    target = Path(__file__).resolve().parents[1] / "public/data/walensee"
    (target / "avalanche-terrain.bin").write_bytes(encode(build(args.folder, args.workers), target))
