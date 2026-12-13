# Swiss 3D Ski Atlas

The app uses WebGL and serves static assets from `public/`. From this folder, run `npm run dev` with Python 3 available and open [the local atlas](http://127.0.0.1:4587/). Alternatively, serve `public/` with any static HTTP server. All map assets and the Three.js runtime are local. There is no build step or API key.

Choose a region from the map header or press / to search for a region, village, mountain, piste or lift. Only the selected 20 × 20 km map loads. The default is Davos Klosters, including for existing view links.

| Local map | Northwest corner (LV95) | Piste features | Lift features | Footprints |
| --- | --- | ---: | ---: | ---: |
| [Davos Klosters](http://127.0.0.1:4587/) | E 2772000, N 1197000 | 289 | 82 | 2,251 |
| [Arosa Lenzerheide](http://127.0.0.1:4587/?region=arosa) | E 2755000, N 1190000 | 381 | 63 | 546 |
| [Laax Flims Falera](http://127.0.0.1:4587/?region=laax) | E 2728000, N 1201000 | 290 | 54 | 1,278 |
| [Flumserberg](http://127.0.0.1:4587/?region=flumserberg), [Wildhaus](http://127.0.0.1:4587/?region=wildhaus), [Chäserrugg](http://127.0.0.1:4587/?region=chaeserrugg) | E 2731000, N 1232000 | 258 | 67 | 1,345 |

Flumserberg, Wildhaus and Chäserrugg open different views of the same Walensee square. Counts include neighbouring ski areas in each square. A route can have several mapped segments or polygons. Purple marks pistes with no recorded grade. Try **Urdenbahn** in Arosa Lenzerheide or **Falera - Curnius** in Laax Flims Falera.

Drag with one finger or the mouse to pan. Choose **Orbit** and drag sideways to rotate or vertically to tilt. Switch back to **Pan** to move around. Pinch to zoom, twist two fingers to rotate, or tap the compass to face north. With a mouse, scroll to zoom at the pointer and Shift-drag or right-drag to orbit. Arrow keys pan, Shift + arrows rotate and tilt, and + or − zoom.

Click a feature or choose a footprint from the map controls. Use the link icon to copy a URL with the current region, camera, layers and selection. The URL does not grant new access. The historical surveys cannot establish current avalanche danger or whether a piste is open.

Turn on **Avalanche terrain** under **Avalanches** to see potential release areas in pink and simulated paths and runout in turquoise. Click bare terrain to inspect the model at that point. The layer loads on first use and stays independent of historical footprints and the woodland switch. Neither model provides a live forecast. Unshaded terrain can still be hazardous.

- **Flumserberg, Wildhaus and Chäserrugg** share an experimental model. Compare **Typical** and **Infrequent** in the legend. Infrequent allows more starting zones and longer paths. Copying the view link preserves the scenario. The settings have no local validation. Do not use these estimates for route decisions.
- **Davos, Arosa and Laax** use the Graubünden 10-year scenario. The dashed line in Laax marks the model boundary. Parts of the northern map lie outside Graubünden.

## Historical avalanche footprints

Each map opens with all its footprints visible. The source menu omits empty datasets. Filter by source and year under **Avalanches**, use the arrows to step between available years, or select a footprint to fly to it. Click repeatedly where outlines overlap to cycle through them. Shared links preserve both filters and the selected outline. Original 2018 and 2019 survey links still work.

| Source | Davos Klosters | Arosa Lenzerheide | Laax Flims Falera | Walensee |
| --- | ---: | ---: | ---: | ---: |
| StorMe | 559 | 245 | 250 | 848 |
| Aerial imagery, February and March 1999 | 440 | 65 | 375 | 31 |
| Selected wet-snow avalanches, 2011–2014 | 234 | 0 | 0 | 0 |
| SPOT6 imagery, 24 January 2018 | 739 | 124 | 439 | 294 |
| SPOT6 imagery, 16 January 2019 | 273 | 112 | 214 | 172 |
| Reference photographs, winter 2020/21 | 6 | 0 | 0 | 0 |

The Davos register spans January 1602 to April 2026 and includes 29 undated outlines. The Laax square includes StorMe records from Graubünden, Glarus and St. Gallen. The Walensee square includes 848 outlines from 629 StorMe entries in St. Gallen and Glarus.

Footprints may cover the same avalanche in different sources. A single StorMe record can also include several outlines. Lighter shading marks presumed extents. Imagery dates indicate when the image was acquired. Register dates use the recorded precision, with unknown dates grouped under **Undated**. Coverage varies by source and year, so counts cannot establish trends or current conditions.

The note below the year filter shows which sources contribute outlines. The arrows skip years without outlines. [StorMe recording guidance](https://www.gr.ch/DE/institutionen/verwaltung/diem/awn/dokumentenliste_afw/3_1_3_Erfassungshandbuch_StorMe_3.0.pdf#page=5) prioritizes damage, settlements and infrastructure. For example, the Davos map has one StorMe outline in 2017. In a [separate Davos study area](https://tc.copernicus.org/articles/14/737/2020/#section2), researchers recorded 1,522 avalanches that year. To reproduce that count, filter the [Schweizer et al. observation file](https://doi.org/10.16904/envidat.134) (data set 1) for `date_release` beginning with `2017-`. The public CSV lacks coordinates and polygons, so those observations cannot be placed on this map.

See [source credits, licenses and rebuild instructions](scripts/avalanche_history.md) for the four additional datasets. The aerial survey, StorMe and ODbL extracts are distributed separately.

See [how to rebuild the regional maps](scripts/regions.md) for the new terrain, ski, landscape and avalanche extracts.

## Source files

- `regions.js` defines origins, asset paths, camera presets and regional view links.

- `atlas.js` loads assets and controls terrain rendering, map navigation, selection and view links.
- `winter-terrain.js` uses elevation and slope to shade snow and rock. A fixed northwest light casts ridge shadows. The winter colours are illustrative and provide no information about current snow cover or avalanche danger.
- `winter-forest.js` draws snow on the instanced conifers. `winter-buildings.js` adds illustrative roofs, façades and windows to the surveyed meshes.
- `navigation.js` handles pointer gestures and transitions between one and two fingers.
- `avalanches.js` indexes footprints and handles source and year filtering and inspection details.
- `explorer.js` implements search and terrain profiles. Profiles sample the height model along the mapped line. Segments can cover only part of a route.
- `index.html`, `atlas.css` and `icons.js` define the interface.
- `data/` contains Swiss LV95 extracts. Davos files are at the top level and the other maps use `arosa/`, `laax/` and `walensee/`. Coordinates are metres east and south from the northwest corner listed above. The binary assets are gzip streams. Serve as binary without manually applying a Content-Encoding header. If your host applies transfer compression automatically, it should leave the original bytes intact after browser decompression.
- `npm test` checks JavaScript syntax, navigation gestures and the bundled map data. For browser checks, search for Jatzpiste, confirm its profile, toggle woodland, copy and reopen the link, inspect a survey and a StorMe entry and fly to Davos Dorf.

## Avalanche terrain data

The Walensee layer uses [AutoATES v3](https://github.com/AutoATES/autoATES-v3.0-issw) to estimate potential release areas and [AvaFrame com4FlowPy](https://docs.avaframe.org/en/latest/moduleCom4FlowPy.html) to model paths and runout. The inputs are swissALTI3D and FOEN / WSL NFI vegetation heights. Both scenarios use western Canadian defaults on a 10 m grid and have no assigned Swiss return period. See the [Walensee model inputs, assumptions and rebuild instructions](scripts/regions.md#experimental-walensee-avalanche-terrain).

The Graubünden layer uses the 10-year return period scenario with forest cover from Y. Bühler, P. Bebi and M. Christen (2022), [Large Scale Hazard Indication Simulations for avalanches, canton of Grisons](https://doi.org/10.16904/envidat.316), WSL/SLF, EnviDat (WSL Data Policy). The [study](https://doi.org/10.5194/nhess-22-1825-2022) describes the model and its limitations. The return period describes the simulated conditions. It does not predict how often an individual slope will release.

To regenerate `public/data/avalanche-terrain.bin`, extract `10yfor.7z` from the dataset and run `uv run --with fiona --with rasterio scripts/avalanche_terrain.py /path/to/10yFor`. The script rasterizes the release polygons and simulation outlines onto the atlas extent. The gzip stream holds 4000 × 4000 cells at 5 m spacing, starting in the northwest. Each cell has two bytes (0 or 255) for potential release and simulated flow respectively. Release takes precedence where they overlap. The grid spacing describes the display resolution, and the model boundaries are approximate.

## Data credits

© swisstopo, [swissALTI3D](https://www.swisstopo.admin.ch/en/height-model-swissalti3d), [swissBUILDINGS3D 3.0 Beta](https://www.swisstopo.admin.ch/en/landscape-model-swissbuildings3d-3-0-beta) and [Base Map](https://www.swisstopo.admin.ch/en/web-maps-base-map). Geometry is simplified. Tree symbols represent estimated canopy peaks derived from the FOEN / WSL National Forest Inventory LiDAR vegetation height model (2017 and 2018 around Walensee, 2020 elsewhere).

The run and lift extracts come from [OpenSkiData](https://www.openskidata.org/) © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) and [OpenSkiMap.org](https://openskimap.org/), with ski areas from Skimap.org. Avalanche outlines are from E. Hafner and Y. Bühler, SLF, [24 January 2018](https://doi.org/10.16904/envidat.77) and [16 January 2019](https://doi.org/10.16904/envidat.235). These ski and avalanche extracts are available in each region’s `runs.json`, `lifts.json` and `paths.json` under [ODbL](https://opendatacommons.org/licenses/odbl/1-0/). Dates describe image acquisition. Coverage is incomplete.

Three.js is included under the MIT license in `public/vendor/LICENSE-three`.
