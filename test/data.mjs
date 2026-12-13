import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";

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
for (const events of surveys) {
  assert.ok(events.length && events.every((e) => e.area > 0 && e.polys.length));
}
for (const name of ["surface.webp", "relief.jpg", "roads.png", "labels.json"]) {
  assert.ok(read(name).length);
}
console.log("Atlas data checks passed");
