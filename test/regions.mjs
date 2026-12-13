import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { catalogue, filterFootprints, footprintDetails } from "../public/avalanches.js";
import { dataPath, regionFor, regionLink, regions } from "../public/regions.js";

const legacy = new URL("https://atlas.test/map/?lang=en#camera=1,2,3,4,5&item=r12");
assert.equal(regionFor(legacy).id, "davos");
assert.equal(regionFor(new URL("?region=invalid", legacy)).id, "davos");
assert.equal(dataPath(regionFor(legacy)), "data/");
assert.deepEqual(regions.map((r) => r.id), [
  "davos", "arosa", "laax", "flumserberg", "wildhaus", "chaeserrugg",
]);
for (const spelling of ["Chäserrugg", "chaserrugg", "chaeserrugg"]) {
  const region = regionFor(new URL("?region=" + spelling, legacy));
  assert.equal(region.id, "chaeserrugg");
  assert.equal(new URL(regionLink(legacy, region)).searchParams.get("region"), "chaeserrugg");
}

const walensee = {
  data: "walensee",
  origin: [2731000, 1232000],
  counts: [258, 67, 1345],
  dates: ["1999-02-27"],
};

const expected = {
  arosa: {
    origin: [2755000, 1190000],
    villages: ["Arosa", "Lenzerheide/Lai"],
    summit: "Weisshorn",
    lift: "Urdenbahn",
    run: "Dieschen",
    counts: [381, 63, 546],
    dates: ["1999-02-25", "1999-03-01"],
  },
  laax: {
    origin: [2728000, 1201000],
    villages: ["Laax GR", "Flims Dorf", "Falera"],
    summit: "Bündner Vorab",
    lift: "Falera - Curnius",
    run: "Flims Oberdorf",
    counts: [290, 54, 1278],
    dates: ["1999-03-01"],
  },
  flumserberg: {
    ...walensee,
    villages: ["Flumserberg Tannenheim", "Unterterzen"],
    summit: "Leist",
    lift: "BergJet (Tannenboden - Maschgenkamm)",
    run: "Chrüzpiste",
  },
  wildhaus: {
    ...walensee,
    villages: ["Wildhaus"],
    summit: "Gamserrugg",
    lift: "Gamsalpbahn",
    run: "Oberdorf-Wildhaus",
  },
  chaeserrugg: {
    ...walensee,
    villages: ["Unterwasser", "Alt St. Johann"],
    summit: "Chäserrugg",
    lift: "Luftseilbahn Iltios-Chäserrugg",
    run: "Chäserrugg Ostabfahrt",
  },
};

const inBounds = (n) => Number.isFinite(n) && n >= 0 && n <= 20000;
for (const region of regions) {
  const url = new URL(regionLink(legacy, region));
  assert.equal(regionFor(url), region);
  assert.equal(url.hash, "", "Do not reuse coordinates or item indices across maps");
  assert.equal(url.searchParams.get("lang"), "en");
  assert.equal(regionLink(url, regions[0]), legacy.href.split("#")[0]);
  for (const [, x, z, distance] of region.views)
    assert.ok(inBounds(x) && inBounds(z) && distance > 0);

  if (region.id === "davos") continue; // Detailed legacy checks in data.mjs.
  const checks = expected[region.id];
  assert.deepEqual(region.origin, checks.origin);
  const base = new URL("../public/" + dataPath(region), import.meta.url);
  const read = (name) => readFileSync(new URL(name, base));
  const json = (name) => JSON.parse(read(name + ".json"));
  const unpack = (name) => gunzipSync(read(name + ".bin"));

  const labels = json("labels");
  for (const village of checks.villages)
    assert.ok(labels.some((p) => p[2] === village && p[4] === "village"), village);
  const dem = unpack("dem");
  assert.equal(dem.length, 2501 * 2501 * 2);
  const [x, z, , , , altitude] = labels.find(
    (p) => p[2] === checks.summit && p[3] === "mountain_peak",
  );
  let height = 0;
  for (let i = 0; i <= Math.round(x / 8); i++)
    height += dem.readInt16LE(2 * (2501 * Math.round(z / 8) + i));
  assert.ok(Math.abs(height / 5 - altitude) < 10, checks.summit);

  const runs = json("runs"), lifts = json("lifts");
  assert.ok(runs.some((r) => r.n === checks.run && !r.a));
  const lift = lifts.find((r) => r.n === checks.lift);
  assert.ok(lift, checks.lift);
  if (checks.data === "walensee") {
    assert.equal(dataPath(region), "data/walensee/");
    assert.equal(region.terrain, "autoates");
    assert.equal(region.canton, "St. Gallen");
    for (const name of region.landmarks)
      assert.ok(labels.some((p) => p[2] === name), name);
    for (const name of region.stations)
      assert.ok(labels.some((p) => p[2] === name && p[3] === "poi"), name);
    const midX = (lift.p[0] + lift.p.at(-2)) / 2;
    const midZ = (lift.p[1] + lift.p.at(-1)) / 2;
    for (const [u, v] of [region.views[0].slice(1), region.portrait])
      assert.ok(Math.hypot(u - midX, v - midZ) < 1500, region.name);
  }
  for (const { p, a, d, l } of [...runs, ...lifts]) {
    assert.ok(d && l > 0);
    assert.ok(p.length >= (a ? 6 : 4) && p.length % 2 === 0 && p.every(inBounds));
  }

  const archive = catalogue(...["paths", "aerial", "wet", "reference", "register"].map(json));
  assert.deepEqual([runs.length, lifts.length, archive.all.length], checks.counts);
  assert.equal(new Set(archive.all.map((a) => a.key)).size, archive.all.length);
  assert.deepEqual([...new Set(archive.aerial.map((a) => a.date))].sort(), checks.dates);
  for (const source of ["wet", "reference"])
    assert.equal(filterFootprints(archive, source).source, "all");
  for (const a of archive.all) {
    assert.ok(a.area > 0 && a.polys.length, a.key);
    assert.notEqual(a.hectares, "0.00 ha");
    for (const ring of a.polys.flat())
      assert.ok(ring.length >= 6 && ring.length % 2 === 0 && ring.every(inBounds), a.key);
    assert.doesNotMatch(JSON.stringify(footprintDetails(a, String)), /NaN|undefined|Invalid Date/);
  }

  if (region.terrain === "partial") {
    const ring = json("outside");
    assert.ok(ring.length > 6 && ring.length % 2 === 0 && ring.every(inBounds));
    assert.deepEqual(ring.slice(0, 2), ring.slice(-2));
  }
  if (checks.data === "walensee") {
    assert.deepEqual([archive.register.length, archive[2018].length, archive[2019].length,
      archive.aerial.length], [848, 294, 172, 31]);
  } else {
    assert.equal(region.terrain, region.id === "laax" ? "partial" : "full");
    const terrain = unpack("avalanche-terrain");
    assert.equal(terrain.length, 4000 * 4000 * 2);
    const cells = new Uint16Array(terrain.buffer, terrain.byteOffset, terrain.length / 2);
    assert.ok(cells.includes(0x00ff) && cells.includes(0xff00), "Both terrain classes");
  }
  const buildings = unpack("buildings");
  let offset = 0;
  while (offset < buildings.length) {
    const count = buildings.readUInt16LE(offset + 4);
    assert.ok(count && count % 3 === 0);
    offset += 6 + count * 6;
  }
  assert.equal(offset, buildings.length);
  const trees = unpack("trees");
  assert.ok(buildings.length && trees.length && trees.length % 6 === 0);
  assert.ok(JSON.parse(unpack("ways")).length);
  for (const name of ["surface.webp", "relief.jpg", "roads.png"]) assert.ok(read(name).length);
}
console.log("Region checks passed");
