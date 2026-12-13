"""Clip historical avalanche outlines to the atlas. See scripts/avalanche_history.md."""

import json

import shapefile
import shapely
from pyproj import Transformer
from region import region
from shapely.geometry import box, shape

source, target, extent = region()
bounds = box(*extent)
west, _, _, north = extent
lv03 = Transformer.from_crs(21781, 2056, always_xy=True)


def polygons(g):
    if g.geom_type == "Polygon":
        if g.area:
            yield g
    elif hasattr(g, "geoms"):
        for part in g.geoms:
            yield from polygons(part)


def ring(line):
    return [c for x, y in list(line.coords)[:-1]
            for c in (round(x - west, 1), round(north - y, 1))]


def outline(g, **metadata):
    if not g.is_valid:
        g = shapely.make_valid(g)
    clipped = g.intersection(bounds)
    if not clipped.area:
        return
    simplified = shapely.set_precision(clipped.simplify(2), 0.1)
    parts = [[ring(p.exterior), *map(ring, p.interiors)] for p in polygons(simplified)]
    if not parts:
        raise ValueError(f"Lost footprint {metadata}")
    # A StorMe event can include sub-square-metre fragments.
    area = round(g.area) or round(g.area, 3)
    yield dict(**metadata, area=area, cut=not bounds.covers(g), polys=parts)


def aerial():
    with shapefile.Reader(str(source / "avalanches1999_endversion1.shp")) as reader:
        for feature in reader.iterShapeRecords(bbox=bounds.bounds):
            r = feature.record
            # The source Id field is zero throughout this region.
            yield from outline(shape(feature.shape.__geo_interface__), id=r.oid,
                               date=r.acq_date_i.isoformat(), typ=r.typ, size=r.sze)


def wet():
    for file in sorted((source / "wet").glob("*.shp")):
        with shapefile.Reader(str(file), encoding="latin1") as reader:
            for feature in reader.iterShapeRecords():
                g = shape(feature.shape.__geo_interface__)
                r = feature.record
                yield from outline(shapely.transform(g, lv03.transform, interleaved=False),
                                   id=r.OBJECTID, date=r.DATUM1.isoformat(), place=r.ORT)


def reference():
    with shapefile.Reader(str(source / "Reference.shp")) as reader:
        for feature in reader.iterShapeRecords():
            yield from outline(shape(feature.shape.__geo_interface__),
                               id=feature.record.aval_name, date="2020/21")


def register():
    directory = source if target.name == "data" else source / target.name

    def features(file):
        return json.loads((directory / file).read_text())["features"]

    # Several footprints can share an event. Some event points lie outside the map.
    events = {f["properties"]["primaerschluessel_bi_id"]: f["properties"]
              for f in features("wide.json")}
    precision = {"unbekannt": 0, "Jahr": 4, "Monat": 7, "Tag": 10, "Stunde": 10, "Minute": 10}
    for feature in features("av.json"):
        p = feature["properties"]
        event = events[p["fremdschluessel_bi_id"]]
        date = event["ereignisdatum"][:precision[event["datumsgenauigkeit"]]]
        yield from outline(shape(feature["geometry"]), id=p["primaerschluessel_pr_id"],
                           record=p["storme_nummer"], date=date, evidence=p["evidenz"],
                           typ=p["teilprozess_lawine"],
                           place=event["name_der_lokalitaet"] or event["gemeinde"])


for dataset in (aerial, wet, reference, register):
    rows = sorted(dataset(), key=lambda r: (r["date"], r["area"], r["id"]), reverse=True)
    if (not rows and dataset == register) or len({r["id"] for r in rows}) != len(rows):
        raise ValueError(f"Missing data or duplicate IDs in {dataset.__name__}")
    (target / f"{dataset.__name__}.json").write_text(
        json.dumps(rows, ensure_ascii=False, separators=(",", ":")) + "\n")
    print(dataset.__name__, len(rows))

# Preserve the original Davos survey arrays and their index-based links.
if target.name != "data":
    surveys = []
    for filename in ("aval_outlines16012019.shp", "outlines2018.shp"):
        rows = []
        with shapefile.Reader(str(source / filename)) as reader:
            for f in reader.iterShapeRecords(bbox=extent):
                r = f.record
                rows.extend(outline(shape(f.shape.__geo_interface__), id=r.oid,
                                    alt=round(r.start_zone or 0), end=round(r.dpo_alt or 0),
                                    aspect=r.aspect, typ=r.typ, size=r.sze))
        surveys.append(sorted(rows, key=lambda r: r["area"], reverse=True))
        print(filename, len(rows))
    (target / "paths.json").write_text(json.dumps(surveys, separators=(",", ":")) + "\n")
