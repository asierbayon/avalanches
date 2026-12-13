import { strict as assert } from "node:assert";
import { winterRelief } from "../public/winter-terrain.js";

// Tiny synthetic DEMs use the same 8 m spacing and 20 cm units as the atlas.
const width = 11;
const grid = new Int16Array(width * width).fill(6000);
const level = winterRelief(grid, width);
assert.deepEqual(level, new Uint8Array(5 * 5 * 2));

const slope = (dx, dy) => {
  const plane = grid.map((h, i) => h + dx * (i % width) + dy * Math.floor(i / width));
  const original = plane.slice();
  const pixels = winterRelief(plane, width);
  assert.deepEqual(plane, original, "Map styling cannot change sampled heights");
  return pixels.filter((_, i) => i % 2 === 0);
};
const east = slope(40, 0);
assert.ok(east.every((s) => s === 75), "45° slope across the full grid");
assert.deepEqual(east, slope(0, -40), "Cliffs remain cliffs regardless of aspect");

grid[width + 1] += 220;
const shadow = winterRelief(grid, width).filter((_, i) => i % 2);
assert.equal(shadow[0], 0);
assert.equal(shadow[6], 255);
assert.ok(shadow[12] > shadow[18] && shadow[18] > 0);
assert.equal(shadow[24], 0);
assert.ok(shadow.every((v, i) => !v || i % 6 === 0), "Only cells southeast of the peak fall in shadow");
console.log("Winter terrain checks passed");
