# Davos Klosters 3D Ski Atlas

The app uses WebGL and serves static assets from `public/`. From this folder, run `npm run dev` with Python 3 available and open [the local atlas](http://127.0.0.1:4587/). Alternatively, serve `public/` with any static HTTP server. All map assets and the Three.js runtime are local. There is no build step or API key.

Press / to search villages, mountains, pistes and lifts. Choose a survey and footprint, or click a map feature. Use the link icon to copy a URL with the current camera, layers and selection. The URL does not grant new access. The historical surveys cannot establish current avalanche danger or whether a piste is open.

Turn on **Avalanche terrain** under **Avalanches** to see potential release areas in pink and simulated paths and runout in turquoise. Click bare terrain to inspect the model at that point. The layer loads locally on first use and stays independent of the historical footprints and the woodland switch. It provides no live forecast. Unshaded terrain can still be hazardous.

## Source files

- `atlas.js` loads assets and controls terrain rendering, map navigation, selection and view links.
- `explorer.js` implements search and terrain profiles. Profiles sample the height model along the mapped line. Segments can cover only part of a route.
- `index.html`, `atlas.css` and `icons.js` define the interface.
- `data/` contains Swiss LV95 extracts. Map coordinates are metres east and south from E 2772000, N 1197000. The binary assets are gzip streams. Serve as binary without manually applying a Content-Encoding header. If your host applies transfer compression automatically, it should leave the original bytes intact after browser decompression.
- `npm test` checks JavaScript syntax and the bundled map data. For browser checks, search for Jatzpiste, confirm its profile, toggle woodland, copy and reopen the link, inspect both survey dates and fly to Davos Dorf.

## Avalanche terrain data

The terrain layer uses the 10-year return period scenario with forest cover from Y. Bühler, P. Bebi and M. Christen (2022), [Large Scale Hazard Indication Simulations for avalanches, canton of Grisons](https://doi.org/10.16904/envidat.316), WSL/SLF, EnviDat (WSL Data Policy). The [study](https://doi.org/10.5194/nhess-22-1825-2022) describes the model and its limitations. The return period describes the simulated conditions. It does not predict how often an individual slope will release.

To regenerate `public/data/avalanche-terrain.bin`, extract `10yfor.7z` from the dataset and run `uv run --with fiona --with rasterio scripts/avalanche_terrain.py /path/to/10yFor`. The script rasterizes the release polygons and simulation outlines onto the atlas extent. The gzip stream holds 4000 × 4000 cells at 5 m spacing, starting in the northwest. Each cell has two bytes (0 or 255) for potential release and simulated flow respectively. Release takes precedence where they overlap. The grid spacing describes the display resolution, and the model boundaries are approximate.

## Data credits

© swisstopo, [swissALTI3D](https://www.swisstopo.admin.ch/en/height-model-swissalti3d), [swissBUILDINGS3D 3.0 Beta](https://www.swisstopo.admin.ch/en/landscape-model-swissbuildings3d-3-0-beta) and [Base Map](https://www.swisstopo.admin.ch/en/web-maps-base-map). Geometry is simplified. Tree symbols represent estimated canopy peaks derived from the 2020 FOEN / WSL National Forest Inventory LiDAR vegetation height model.

The run and lift extracts come from [OpenSkiData](https://www.openskidata.org/) © OpenStreetMap contributors and Skimap.org. Avalanche outlines are from E. Hafner and Y. Bühler, SLF, [24 January 2018](https://doi.org/10.16904/envidat.77) and [16 January 2019](https://doi.org/10.16904/envidat.235). These ski and avalanche extracts are available in `data/runs.json`, `data/lifts.json` and `data/paths.json` under [ODbL](https://opendatacommons.org/licenses/odbl/1-0/). Dates describe image acquisition. Coverage is incomplete.

Three.js is included under the MIT license in `public/vendor/LICENSE-three`.
