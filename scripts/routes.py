"""Clip OpenSkiData and Swiss Base Map geometry to one atlas square."""

import gzip
import json
from collections import defaultdict

import mapbox_vector_tile
import shapely
from PIL import Image, ImageDraw
from pyproj import Transformer
from region import region
from shapely.geometry import box, shape

source, target, extent = region(expansion=True)
bounds = box(*extent)
west, _, _, north = extent
wgs = Transformer.from_crs(4326, 2056, always_xy=True)
mercator = Transformer.from_crs(3857, 2056, always_xy=True)


def encode(rows):
    return json.dumps(rows, ensure_ascii=False, separators=(",", ":")).encode() + b"\n"


def parts(g):
    if g.is_empty:
        return
    if hasattr(g, "geoms"):
        for item in g.geoms:
            yield from parts(item)
    else:
        yield g


def points(g):
    line = g.exterior if g.geom_type == "Polygon" else g
    return [c for x, y in line.coords for c in (round(x - west), round(north - y))]


def ski(name):
    rows = []
    # The daily export has one feature per line. Skip unrelated regions before parsing.
    with (source / (name + ".geojson")).open() as file:
        for line in file:
            if '"CH"' not in line:
                continue
            f = json.loads(line.rstrip(",\n"))
            p = f["properties"]
            if p["status"] != "operating":
                continue
            if name == "runs" and "downhill" not in p["uses"]:
                continue
            g = shapely.transform(
                shape(f["geometry"]), wgs.transform, interleaved=False
            )
            if not g.is_valid:
                g = shapely.make_valid(g)
            for part in parts(g.intersection(bounds)):
                area = part.geom_type == "Polygon"
                length = round(part.area if area else part.length)
                if not length:
                    continue
                path = points(part.simplify(0.8))
                rows.append(
                    {
                        "n": p["name"] or "",
                        "r": p["ref"] or "",
                        "d": p.get("liftType") or p.get("difficulty") or "unknown",
                        "p": path,
                        "a": int(area),
                        "l": length,
                        "cut": not bounds.covers(g),
                    }
                )
    print(target.name, name, len(rows), sorted({r["d"] for r in rows}))
    (target / (name + ".json")).write_bytes(encode(rows))


def basemap():
    labels, ways = {}, []
    span = 40075016.68557849 / 2**14
    for path in sorted((source / target.name).glob("*.pbf")):
        u, v = map(int, path.stem.split("-"))
        tiles = mapbox_vector_tile.decode(
            path.read_bytes(), default_options={"y_coord_down": True}
        )
        for layer in (
            "place",
            "mountain_peak",
            "poi",
            "water_name",
            "housenumber",
            "transportation_name",
            "transportation",
            "water",
            "waterway",
        ):
            if layer not in tiles:
                continue
            size = tiles[layer]["extent"]
            clip = box(0, 0, size, size)

            def project(x, y, u=u, v=v, size=size):
                return mercator.transform(
                    (u - 8192 + x / size) * span, (8192 - v - y / size) * span
                )

            for f in tiles[layer]["features"]:
                p = f["properties"]
                kind = p.get("class", "")
                if layer == "poi" and kind not in (
                    "aerialway",
                    "railway",
                    "funicular",
                    "lodging",
                    "school",
                    "sports_centre",
                    "attraction",
                    "hospital",
                ):
                    continue
                g = shape(f["geometry"])
                if not g.is_valid:
                    g = shapely.make_valid(g)
                # Discard tile buffers to avoid drawing duplicate road segments.
                g = g.intersection(clip)
                if g.is_empty:
                    continue
                g = shapely.transform(g, project, interleaved=False).intersection(
                    bounds
                )
                if g.is_empty:
                    continue
                if layer in ("water", "waterway", "transportation"):
                    if layer == "water":
                        kind = "water"
                    if kind in ("motorway", "trunk"):
                        kind = "primary"
                    if kind not in styles or p.get("brunnel") == "tunnel":
                        continue
                    for part in parts(g):
                        if (
                            part.geom_type in ("LineString", "Polygon")
                            and part.length >= 1
                        ):
                            ways.append([kind, points(part.simplify(0.5))])
                else:
                    name = p.get("name") or p.get("housenumber")
                    if not name:
                        continue
                    x, y = points(g.representative_point())
                    labels[layer, name, x, y] = [
                        x,
                        y,
                        name,
                        layer,
                        kind,
                        round(p.get("ele", 0)),
                    ]
    print(target.name, len(ways), "ways,", len(labels), "labels")
    (target / "labels.json").write_bytes(encode(list(labels.values())))
    (target / "ways.bin").write_bytes(gzip.compress(encode(ways), mtime=0))
    roads = Image.new("RGBA", (8192, 8192))
    draw = ImageDraw.Draw(roads)
    lines = defaultdict(list)
    for kind, coords in ways:
        lines[kind].append([v * roads.width / 20000 for v in coords])
    for kind, (color, width) in styles.items():
        for path in lines[kind]:
            if kind == "water":
                draw.polygon(path, fill=color)
            else:
                if width > 1:
                    draw.line(path, fill="#697882bc", width=width + 1)
                draw.line(path, fill=color, width=width)
    roads.resize((4096, 4096), Image.Resampling.LANCZOS).quantize(
        colors=128, method=Image.Quantize.FASTOCTREE
    ).save(target / "roads.png")


styles = {
    "water": ("#4cabc3", 0),
    "stream": ("#4593b2bf", 1),
    "river": ("#439ab5", 2),
    "footway": ("#8879708a", 1),
    "trail": ("#80524288", 1),
    "path": ("#765d457a", 1),
    "track": ("#98897cbb", 1),
    "minor": ("#fbf8ef", 2),
    "service": ("#fbf8ef", 2),
    "tertiary": ("#fbf8ef", 2),
    "secondary": ("#f9d793", 3),
    "primary": ("#f9d793", 4),
    "rail": ("#343f48", 1),
}

ski("runs")
ski("lifts")
basemap()
