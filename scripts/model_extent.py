"""Clip the area outside EnviDat 316's cantonal model to the Laax map."""

import json

import fiona
import shapely
from pyproj import Transformer
from region import region
from shapely.geometry import box, shape

source, target, bounds = region(expansion=True)
west, _, _, north = bounds
lv03 = Transformer.from_crs(21781, 2056, always_xy=True)
with fiona.open(source) as data:
    canton = shape(next(iter(data)).geometry)
outside = box(*bounds).difference(
    shapely.transform(canton, lv03.transform, interleaved=False)
)
if not outside.is_empty:
    coords = outside.simplify(1).exterior.coords
    ring = [c for x, y in coords for c in (round(x - west), round(north - y))]
    (target / "outside.json").write_text(json.dumps(ring, separators=(",", ":")) + "\n")
