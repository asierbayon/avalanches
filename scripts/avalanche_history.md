# Avalanche footprint sources

These extracts are distributed separately from the original SPOT6 surveys. Coordinates are metres east and south of the northwest corner of the atlas in LV95. Geometry is clipped to the 20 km square and simplified with a 2 m tolerance. Areas are measured on full source polygons before clipping. IDs identify footprints within a dataset. Overlaps across sources are expected.

- `aerial.json` — E. D. Hafner and J. F. Dal, [Avalanche outlines February and March 1999 from aerial imagery](https://doi.org/10.16904/envidat.579), EnviDat, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). All 440 Davos outlines are from 25 February imagery. The date is the acquisition date. IDs are zero-based shapefile row numbers for this release.
- `wet.json` — Swiss Avalanche Warning Service, [Selected wet snow avalanche activity data Davos, Switzerland (2011–2014)](https://doi.org/10.16904/envidat.39), EnviDat, [ODbL](https://opendatacommons.org/licenses/odbl/1-0/). The 234 Davos outlines are a size-selected subset. The dates come from DATUM1 in the archive. Coordinates are transformed from LV03.
- `reference.json` — E. D. Hafner, [Data reliability study](https://doi.org/10.16904/envidat.423), EnviDat, [ODbL](https://opendatacommons.org/licenses/odbl/1-0/). Only the six [winter 2020/21 reference outlines](https://nhess.copernicus.org/articles/23/2895/2023/) are included. The participants mapped the same avalanches repeatedly.
- `register.json` — Quelle: [Naturereigniskataster (StorMe)](https://geodienste.ch/services/naturereigniskataster), Kanton Graubünden, 12.12.2026. [Cantonal terms](https://geo.gr.ch/fileadmin/user_upload/Geodaten/Nutzungsbedingungen/Nutzungsbestimmungen.pdf) apply to reuse and redistribution. Hinsichtlich der inhaltlichen Richtigkeit, Genauigkeit, Aktualität und Vollständigkeit der veröffentlichten Informationen wird keine Gewähr übernommen.

The 559 Davos StorMe polygons represent 519 register entries. An entry may describe several avalanches. Store only the known date precision down to the day. Unknown dates stay blank even when a record number contains a year. Evidence describes the source classification of the mapped extent.

## Rebuild

These commands rebuild Davos Klosters. See [regional rebuild instructions](regions.md) for Arosa, Laax and Walensee, including additional dates and cantonal credits.

In a scratch directory outside the project, extract the following from the linked datasets.

1. From EnviDat 579, unpack the nested avalanche_data_1999.zip and place avalanches1999_endversion1.* in the scratch directory.
2. From EnviDat 39, unpack wetsnowactivitydata.zip into a wet/ subdirectory.
3. From EnviDat 423, place Study2/Aval_mappings/Reference.* in the scratch directory.
4. In that directory, fetch both GeoJSON layers from the cantonal service. The second query includes a buffer to find the related event points. A later snapshot may require updating the counts, publication date and tests.

```sh
wfs='https://geodienste.ch/db/naturereigniskataster_v1_0_0/deu?SERVICE=WFS&VERSION=1.1.0&REQUEST=GetFeature&OUTPUTFORMAT=geojson'
curl -fsSL "$wfs&TYPENAME=prozessraum_lawine&BBOX=2772000,1177000,2792000,1197000,EPSG:2056" -o av.json
curl -fsSL "$wfs&TYPENAME=basisinformationen&BBOX=2762000,1167000,2802000,1207000,EPSG:2056" -o wide.json
```

From the project root run `uv run --with pyshp==3.1.14 --with shapely==2.2.0 --with pyproj==3.8.0 scripts/avalanche_history.py /path/to/scratch`. These dependencies are only used to build the extracts.
