# Rebuild the Arosa, Laax and Walensee maps

The public files are ready to serve. These instructions are for rebuilding them, using a scratch directory outside the repository. Allow several GB for input files. The maps share the same survey and ski exports. Use a fresh scratch directory for a new release because the tile downloader reuses existing files.

## Inputs

- Download the [OpenSkiData](https://www.openskidata.org/) runs and lifts GeoJSON exports once and decompress them to `runs.geojson` and `lifts.geojson`. The bundled extracts use the 13 December 2026 release. The provider limits automated downloads to once per day. Each output row represents a mapped line or polygon. Status filters describe the source snapshot and cannot establish whether a lift or piste is open.
- Unpack [EnviDat 77](https://doi.org/10.16904/envidat.77) and [EnviDat 235](https://doi.org/10.16904/envidat.235) so `outlines2018.shp`, `aval_outlines16012019.shp` and their sidecar files are in the scratch directory. IDs are zero-based source row numbers. See the [atlas credits](../README.md#data-credits) for the ODbL extracts.
- Follow steps 1–3 of the [historical archive instructions](avalanche_history.md#rebuild) for aerial, wet-snow and reference data. The last two datasets have no intersecting outlines on these maps. Arosa has 63 aerial outlines from 25 February 1999 and two from 1 March. All 375 Laax aerial outlines are from 1 March. The 31 Walensee outlines are from 27 February.
- For Arosa and Laax only, from [EnviDat 316](https://doi.org/10.16904/envidat.316), extract `10yfor.7z` to get the `10yFor/` directory. Save the cantonal extent resource as `extent_kt_gr.json`. The model extent uses LV03. The model polygons use LV95. The Laax map shows the approximate boundary as a dashed line and shades the area outside it grey.
- The script downloads Swiss Base Map zoom 14 vector tiles, swissALTI3D 2 m tiles, swissBUILDINGS3D 3.0 Beta geodatabases, [FOEN / WSL vegetation heights](https://data.geo.admin.ch/api/stac/v0.9/collections/ch.bafu.landesforstinventar-vegetationshoehenmodell_lidar) and [StorMe](https://geodienste.ch/services/naturereigniskataster) polygons and event records. Building triangles and tree symbols approximate the landscape. Walensee combines the 2017 and 2018 flight areas, preferring 2018 where they overlap. The other squares use 2020. Unavailable canopy samples produce no trees.

## Commands

Run from the repository root with Python 3.13, curl and uv. Replace the scratch path with the location of the input files.

```sh
scratch=/path/to/scratch
uv venv --python 3.13 "$scratch/venv"
source "$scratch/venv/bin/activate"
uv pip install fiona==1.10.1 numpy==2.5.5 rasterio==1.5.2 scipy==1.18.1 pillow==13.0.0 requests==2.34.2 pyshp==3.1.14 shapely==2.2.0 pyproj==3.8.0 mapbox-vector-tile==2.3.0
for region in arosa laax walensee; do
  python -B scripts/swiss_tiles.py "$scratch" --region "$region"
  python -B scripts/landscape.py "$scratch" --region "$region"
  python -B scripts/routes.py "$scratch" --region "$region"
  python -B scripts/avalanche_history.py "$scratch" --region "$region"
  if [ "$region" != walensee ]; then
    python -B scripts/avalanche_terrain.py "$scratch/10yFor" --region "$region"
  fi
done
python -B scripts/model_extent.py "$scratch/extent_kt_gr.json" --region laax
npm test
```

Rebuild the separate Walensee terrain grid below if needed. The square origins in `region.py` and `public/regions.js` must agree. Updated survey or ski exports may change counts, source credits and indices used in saved links. Leave the original Davos arrays in place to preserve legacy links.

## Experimental Walensee avalanche terrain

The Graubünden simulation ends outside this map. The atlas estimates potential release and flow for Flumserberg, Wildhaus and Chäserrugg with [AutoATES v3.0, ISSW 2026 snapshot](https://github.com/AutoATES/autoATES-v3.0-issw) (Sykes, Knies, Haegeli, Anthony-Malone & Statham) and [AvaFrame com4FlowPy](https://docs.avaframe.org/en/latest/moduleCom4FlowPy.html). This is an independent experiment with the western Canadian defaults. It has no local calibration or validation. Neither scenario estimates a Swiss return period, current danger or route safety.

1. Average the 2026 swissALTI3D 2 m elevations onto a 10 m LV95 grid. Count 1 m NFI vegetation samples taller than 5 m in each cell as a canopy percentage proxy. Prefer 2018 over 2017 where both are available. The missing samples in this extract are on Walensee and count as open. Run on a 26 km square to allow flows from up to 3 km beyond the visible map. Longer paths from outside the buffer can be missed.
2. Use the snapshot's slope, wind shelter and forest membership functions and 1,000 m² sieve. The Typical scenario uses the upstream `frequent` settings (release threshold 0.25 and reach angle 30°). Infrequent uses `extreme` (0.05 and 18°). Pass the sieved release cells and scaled forest cover to the same Numba kernel as the workshop. Each worker runs a subset of starts over the whole domain. Union cells reached at least once. These are binary footprints, without intensity or ATES ratings.
3. Crop to the original map. Omit cells centred on the Swiss Base Map water polygons in the bundled `ways.bin` after simulation. This keeps the overlay and point queries consistent along steep shores. Write `public/data/walensee/avalanche-terrain.bin` as one gzip stream containing Typical then Infrequent, each 2000 × 2000 cells in rows starting at the northwest corner. As on the other maps, each cell has a release byte then a flow byte (0 or 255). Release takes precedence in overlaps.

Run from the project root in a separate Python environment. The following uses Debian 13 with system Python 3.13 and python3-gdal 3.10.3 installed. The upstream repositories stay outside the atlas. Only the raster steps and the Numba engine are needed. Allow about 1 GB of working memory per worker plus the main process.

```sh
model="$scratch/walensee-model"
mkdir -p "$model"
git clone https://github.com/AutoATES/autoATES-v3.0-issw.git "$model/autoates-src"
git -C "$model/autoates-src" checkout 5558c16469173cd14725576c1a5a60b7a8e14628
git clone https://github.com/OpenNHM/AvaFrame.git "$model/avaframe-src"
git -C "$model/avaframe-src" checkout c745a2dec4a7978ac9a8ef100068fae7f6db6d13
uv venv --python /usr/bin/python3 --system-site-packages "$model/venv"
py="$model/venv/bin/python"
uv pip install --python "$py" numpy==2.5.5 rasterio==1.5.2 scipy==1.18.1 numba==0.68.1 psutil==7.2.2 geopandas==1.2.1 pandas==3.1.2 shapely==2.2.0 scikit-image==0.26.0
"$py" -B scripts/walensee_inputs.py "$scratch" "$model"
PYTHONPATH="$model/autoates-src:$model/avaframe-src" NUMBA_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 \
  "$py" -B scripts/walensee_terrain.py "$model" --workers 4
npm test
```

## StorMe sources

Quelle: [Naturereigniskataster (StorMe)](https://geodienste.ch/services/naturereigniskataster). The Arosa map includes 245 polygons from [Kanton Graubünden](https://geo.gr.ch/geodaten/nutzungsbedingungen), 12.12.2026. The Laax map includes 127 polygons from Graubünden, 54 from [Kanton Glarus](https://geodienste.ch/pdfs/GL/naturereigniskataster/data/ktgl-ogd-geo-20180601.pdf) and 69 from [Kanton St. Gallen](https://www.sg.ch/bauen/geoinformation/datenbezug/agb.html), the latter two dated 13.12.2026. The Walensee square includes 847 St. Gallen polygons and one Glarus polygon, both sources dated 13.12.2026. Cantonal terms apply. The map is for information only and has no legal effect. Hinsichtlich der inhaltlichen Richtigkeit, Genauigkeit, Aktualität und Vollständigkeit der veröffentlichten Informationen wird keine Gewähr übernommen.
