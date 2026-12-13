import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { regions } from "../public/regions.js";
import { terrainGrids, terrainZone } from "../public/terrain.js";

function unpack(folder, model) {
  const path = new URL("../public/data/" + folder + "avalanche-terrain.bin", import.meta.url);
  return terrainGrids(gunzipSync(readFileSync(path)), model);
}
const zone = (data, width, x, z) => terrainZone({ data, width }, x, z);

const davos = unpack("", "full");
assert.equal(davos.size, 4000);
assert.equal(davos.infrequent, null);
assert.match(zone(davos.typical, davos.size, 13492.5, 14002.5), /release/);
assert.match(zone(davos.typical, davos.size, 15332.5, 15802.5), /runout/);

const { size, typical, infrequent } = unpack("walensee/", "autoates");
assert.equal(size, 2000);
assert.throws(() => terrainGrids(typical, "autoates"), /Invalid/);
assert.throws(() => terrainGrids(typical, "full"), /Invalid/);
// A path in Typical can itself be a start in Infrequent. Check one cell
// at each resort so an axis flip or swapped scenario order fails the test.
for (const [x, z] of [[8145, 15985], [13185, 4835], [10815, 5455]]) {
  assert.match(zone(typical, size, x, z), /runout/);
  assert.match(zone(infrequent, size, x, z), /release/);
}
for (const data of [typical, infrequent]) {
  assert.equal(data.length, size * size * 2);
  for (let i = 0; i < data.length; i += 2) {
    const value = data[i] + 256 * data[i + 1];
    if (value !== 0 && value !== 255 && value !== 65280)
      assert.fail("Invalid or overlapping classes at cell " + i / 2);
  }
  assert.match(zone(data, size, 8000, 11200), /Safety unknown/);
  assert.match(zone(data, size, 7465, 10595), /Unshaded/, "Walensee cliff shoreline");
  assert.equal(zone(data, size, 20000, 20000), zone(data, size, 19995, 19995));
  for (const r of regions.filter((region) => region.data === "walensee")) {
    const [, x, z] = r.views[0];
    const classes = new Set();
    for (let row = z - 1000; row < z + 1000; row += 10)
      for (let col = x - 1000; col < x + 1000; col += 10)
        classes.add(zone(data, size, col, row));
    assert.equal(classes.size, 3, r.name + " should show both classes and unshaded terrain");
  }
}
console.log("Avalanche terrain checks passed");
