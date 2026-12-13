"""Build the local terrain mask from EnviDat 316's extracted 10yFor directory."""

import gzip
import sys
from pathlib import Path

import fiona
import numpy as np
from rasterio.features import rasterize
from rasterio.transform import from_origin

source = Path(sys.argv[1])
target = Path(__file__).resolve().parents[1] / "public/data/avalanche-terrain.bin"
# Both source shapefiles use Swiss LV95. The simulation outlines lack a .prj.
bounds = (2772000, 1177000, 2792000, 1197000)
grid = from_origin(bounds[0], bounds[3], 5, 5)


def mask(filename):
    with fiona.open(source / filename) as shapes:
        return rasterize(
            (feature.geometry for feature in shapes.filter(bbox=bounds)),
            out_shape=(4000, 4000),
            transform=grid,
            default_value=255,
            dtype="uint8",
        )


release = mask("PRA_10y_For_d0.shp")
flow = mask("GRtot10yFor_outlines.shp")
# A release area can also be crossed by another avalanche. Show release first.
flow[release > 0] = 0
pixels = np.stack((release, flow), axis=-1)
target.write_bytes(gzip.compress(pixels.tobytes(), mtime=0))
