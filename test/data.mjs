import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { catalogue, coverageNote, filterFootprints, footprintDetails } from "../public/avalanches.js";

const read = (name) => readFileSync(new URL("../public/data/" + name, import.meta.url));
const json = (name) => JSON.parse(read(name));
const unpack = (name) => gunzipSync(read(name + ".bin"));

assert.equal(unpack("dem").length, 2501 * 2501 * 2, "Expected a 2501 × 2501 grid");
const terrain = unpack("avalanche-terrain");
assert.equal(terrain.length, 4000 * 4000 * 2);
// Check cell centres against the source polygons in LV95, including an overlap.
function terrainAt(east, north) {
  const x = Math.floor((east - 2772000) / 5);
  const z = Math.floor((1197000 - north) / 5);
  const index = 2 * (z * 4000 + x);
  return [terrain[index], terrain[index + 1]];
}
assert.deepEqual(terrainAt(2785492.5, 1182997.5), [255, 0], "Release area 283730");
assert.deepEqual(terrainAt(2787332.5, 1181197.5), [0, 255], "Dischma flow path");
assert.deepEqual(terrainAt(2783237.5, 1186962.5), [0, 0], "Davos Dorf");
assert.equal(unpack("trees").length % 6, 0, "Tree records use three uint16 fields");
assert.ok(JSON.parse(unpack("ways")).length);
const buildings = unpack("buildings");
let offset = 0;
while (offset < buildings.length) {
  const vertices = buildings.readUInt16LE(offset + 4);
  assert.equal(vertices % 3, 0, "Each building surface must contain complete triangles");
  offset += 6 + vertices * 6;
}
assert.equal(offset, buildings.length);
for (const name of ["runs.json", "lifts.json"]) {
  const lines = json(name);
  assert.ok(lines.length);
  for (const { p } of lines) {
    assert.ok(p.length >= 4 && p.length % 2 === 0);
    assert.ok(p.every((n) => Number.isFinite(n) && n >= 0 && n <= 20000));
  }
}
const surveys = json("paths.json");
assert.equal(surveys.length, 2);
const records = catalogue(
  surveys, json("aerial.json"), json("wet.json"), json("reference.json"), json("register.json"),
);
assert.equal(records.all.length, 2251);
assert.equal(new Set(records.all.map((a) => a.key)).size, records.all.length);
for (const a of records.all) {
  assert.ok(a.area > 0 && a.polys.length, a.key);
  for (const polygon of a.polys) {
    assert.ok(polygon.length);
    for (const ring of polygon) {
      assert.ok(ring.length >= 6 && ring.length % 2 === 0, a.key);
      assert.ok(ring.every((n) => Number.isFinite(n) && n >= 0 && n <= 20000), a.key);
    }
  }
  const details = footprintDetails(a, String);
  assert.doesNotMatch(JSON.stringify(details), /NaN|undefined|Invalid Date/);
}
const filtered = (source, year) => filterFootprints(records, source, year).rows;
assert.equal(filtered("2018")[12].key, "2018-16446", "Legacy survey selection");
assert.equal(filtered("2019")[0].key, "2019-733");
assert.equal(filtered("aerial").length, 440);
assert.ok(records.aerial.every((a) => a.when === "25 Feb 1999"));
assert.equal(filtered("all", "1999").length, 516, "Include both the survey and register");
assert.equal(filtered("wet").length, 234);
assert.equal(filtered("all", "2020/21").length, 6);
assert.equal(new Set(records.register.map((a) => a.record)).size, 519);
assert.equal(filtered("register", "undated").length, 29);
assert.equal(filtered("register", "1602")[0].when, "Jan 1602");
assert.equal(filtered("register", "2026").length, 24);
assert.equal(records.all[0].when, "14 Apr 2026");
const presumed = filtered("register", "2026").filter((a) => a.evidence === "vermutet");
assert.equal(presumed.length, 18);
assert.ok(presumed.every((a) => a.when === "Feb 2026"));
assert.equal(filterFootprints(records, "bogus", "bad").rows, records.all);
const note = (source, year) => coverageNote(filterFootprints(records, source, year));
assert.match(note("all", "all"), /varies by year/);
assert.equal(filtered("all", "2017").length, 1);
assert.match(note("all", "2017"), /StorMe only/);
assert.match(note("all", "2018"), /SPOT6 \(739\).*StorMe \(93\)/);
assert.match(note("register", "2018"), /StorMe only/);
assert.match(note("2018"), /24 Jan 2018/);
assert.match(note("all", "2013"), /selected wet-snow/);
assert.match(note("all", "2020/21"), /reference outlines/);
assert.match(note("all", "undated"), /no reliable date/);

for (const name of ["surface.webp", "relief.jpg", "roads.png", "labels.json"]) {
  assert.ok(read(name).length);
}
console.log("Atlas data checks passed");
