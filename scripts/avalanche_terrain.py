"""Build the local terrain mask from EnviDat 316's extracted 10yFor directory."""

import gzip

import fiona
import numpy as np
from rasterio.features import rasterize
from rasterio.transform import from_origin
from region import region

source, target, bounds = region()
if target.name == "walensee":
    raise SystemExit("For Walensee use walensee_terrain.py. See regions.md for inputs.")
# Both source shapefiles use Swiss LV95. The simulation outlines lack a .prj.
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
(target / "avalanche-terrain.bin").write_bytes(gzip.compress(pixels.tobytes(), mtime=0))
