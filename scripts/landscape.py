"""Build terrain, tree and building assets from the regional Swiss tiles."""

import gzip
from collections import defaultdict

import fiona
import numpy as np
import rasterio
from PIL import Image, ImageDraw, ImageFilter
from region import region
from scipy import ndimage

source, target, bounds = region(expansion=True)
source /= target.name
west, _, _, north = bounds


def packed(name, data):
    (target / name).write_bytes(gzip.compress(data, compresslevel=6, mtime=0))


def elevation():
    # Mosaic 2 m tiles. The renderer samples vertices at 8 m, including edges.
    dem = np.full((10000, 10000), np.nan, dtype=np.float32)
    for path in source.glob("swissalti3d*_2_2056_5728.tif"):
        with rasterio.open(path) as tile:
            x = round((tile.bounds.left - west) / 2)
            y = round((north - tile.bounds.top) / 2)
            dem[y : y + 500, x : x + 500] = tile.read(1)
    if not np.all(dem > 0):
        raise ValueError("Missing elevation samples")
    grid = np.pad(dem, 2, mode="edge").reshape(2501, 4, 2501, 4).mean(axis=(1, 3))
    heights = np.rint(grid * 5).astype("<i2")
    heights[:, 1:] -= heights[:, :-1]
    packed("dem.bin", heights.tobytes())
    print(target.name, grid.min(), grid.max())

    # Northwest lighting, with a little extra contrast along ridges.
    z = dem.reshape(5000, 2, 5000, 2).mean(axis=(1, 3))
    dy, dx = np.gradient(z, 4)
    light = (0.79 + 0.43 * dx + 0.43 * dy) / np.sqrt(1 + dx * dx + dy * dy)
    relief = 94 + 142 * light + 6 * (z - ndimage.gaussian_filter(z, 2))
    Image.fromarray(relief.clip(0, 255).astype("uint8")).save(
        target / "relief.jpg", quality=90
    )


def buildings():
    blocks = defaultdict(bytearray)
    shadow = Image.new("L", (5000, 5000))
    draw = ImageDraw.Draw(shadow)
    files = sorted(source.glob("*.gdb.zip"))
    for path in files:
        for roof, layer in enumerate(("Wall", "Roof")):
            with fiona.open("zip://" + str(path.resolve()), layer=layer) as features:
                for feature in features.filter(bbox=bounds):
                    g = feature.geometry
                    if not g:
                        continue
                    polygons = (
                        g.coordinates if g.type == "MultiPolygon" else [g.coordinates]
                    )
                    # The GDB surfaces are triangulated, including vertical faces.
                    vertices = [
                        (round((x - west) * 3), round((north - y) * 3), round(z * 10))
                        for p in polygons
                        for x, y, z in p[0][:-1]
                    ]
                    if len(vertices) != 3 * len(polygons):
                        raise ValueError("Unexpected building surface")
                    if not vertices or any(
                        not (0 <= x <= 60000 and 0 <= y <= 60000)
                        for x, y, _ in vertices
                    ):
                        continue
                    x, y, _ = vertices[0]
                    tile = x // 1500 + 40 * (y // 1500)
                    blocks[tile].extend(
                        np.array([tile, roof, len(vertices)], dtype="<u2").tobytes()
                    )
                    blocks[tile].extend(np.array(vertices, dtype="<u2").tobytes())
                    if roof:
                        for i in range(0, len(vertices), 3):
                            draw.polygon(
                                [
                                    (x / 12 + 1, y / 12 + 1)
                                    for x, y, _ in vertices[i : i + 3]
                                ],
                                255,
                            )
    if not blocks:
        raise ValueError("No buildings")
    packed("buildings.bin", b"".join(blocks[k] for k in sorted(blocks)))
    return shadow.filter(ImageFilter.GaussianBlur(0.85))


def forest():
    # Work in 2 km strips to bound memory. Break ties on flat canopy peaks.
    trees = []
    cover = Image.new("L", (5000, 5000))
    rng = np.random.default_rng(42)
    for i in range(10):
        h = np.load(source / f"forest{i}.npy")
        peaks = h.astype("uint16") * 256 + rng.integers(0, 256, h.shape, dtype="uint16")
        y, x = np.where((h > 5) & (peaks == ndimage.maximum_filter(peaks, size=9)))
        trees.append(np.column_stack((x, y + i * 2000, h[y, x])))
        shade = np.minimum(h, 17) * 15
        cover.paste(
            Image.fromarray(shade).resize((5000, 500), Image.Resampling.BOX),
            (0, i * 500),
        )
    data = np.concatenate(trees).astype("<u2")
    tiles = data[:, 0] // 500 + 40 * (data[:, 1] // 500)
    packed("trees.bin", data[tiles.argsort(kind="stable")].tobytes())
    print(target.name, len(data), "trees")
    shadow = Image.new("L", cover.size)
    shadow.paste(cover, (2, 2))
    return cover, shadow.filter(ImageFilter.GaussianBlur(1.2))


elevation()
roofs = buildings()
Image.merge("RGB", (*forest(), roofs)).save(target / "surface.webp", quality=89)
