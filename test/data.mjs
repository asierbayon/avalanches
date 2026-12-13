import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";

const read = (name) => readFileSync(new URL("../public/data/" + name, import.meta.url));
const json = (name) => JSON.parse(read(name));
const unpack = (name) => gunzipSync(read(name + ".bin"));

assert.equal(unpack("dem").length, 2501 * 2501 * 2, "Expected a 2501 × 2501 grid");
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
