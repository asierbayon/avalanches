import { strict as assert } from "node:assert";
import { bindGestures, groundTransform } from "../public/navigation.js";

const camera = {
  x: 1000, z: 2000, yaw: 0, tilt: 0.32, dist: 500,
  u: 200, v: 400, point: [1100, 2000],
};
assert.deepEqual(groundTransform(camera, 200, 400, 250, 0, 1000), { x: 1050, z: 2000 });
assert.deepEqual(groundTransform(camera, 200, 400, 500, Math.PI / 2, 1000),
  { x: 1100, z: 2100 });
let lastZ = camera.z;
for (let v = 380; v >= 0; v -= 20) {
  const { x, z } = groundTransform(camera, 200, v, 500, 0, 1000);
  assert.equal(x, camera.x);
  assert.ok(z > lastZ && z - lastZ < 33, "Low-angle drag must advance steadily");
  lastZ = z;
}

const view = { dataset: {}, setPointerCapture() {} };
const calls = [];
bindGestures(view, {
  begin: (u, v) => [u, v],
  move: (...args) => calls.push(["move", ...args]),
  orbit: (...args) => calls.push(["orbit", ...args]),
  tap: (...args) => calls.push(["tap", ...args]),
  hover: (...args) => calls.push(["hover", ...args]),
});

function send(type, pointerId, clientX, clientY, options) {
  view["on" + type]({
    type, pointerId, clientX, clientY, button: 0, pointerType: "touch", ...options,
  });
}

// Small touch jitter is a single tap, even with implicit capture loss.
send("pointerdown", 1, 50, 70);
send("pointermove", 1, 54, 72);
send("pointerup", 1, 54, 72);
send("lostpointercapture", 1);
assert.deepEqual(calls.splice(0), [["tap", 54, 72]]);

send("pointerdown", 1, 50, 70);
send("pointermove", 1, 60, 80);
send("pointerdown", 2, 160, 80);
send("pointermove", 1, 30, 100);
send("pointermove", 2, 230, 100);
assert.deepEqual(calls[0], ["move", [50, 70], 60, 80, 1, 0]);
assert.deepEqual(calls.at(-1), ["move", [110, 80], 130, 100, 0.5, 0]);
send("pointermove", 1, 130, 0);
send("pointermove", 2, 130, 200);
assert.ok(Math.abs(calls.at(-1).at(-1) - Math.PI / 2) < 0.1);
calls.length = 0;
send("pointerup", 1, 130, 0);
send("pointermove", 2, 140, 220);
send("pointerup", 2, 140, 220);
assert.deepEqual(calls.splice(0), [["move", [130, 200], 140, 220, 1, 0]]);

for (const type of ["pointercancel", "lostpointercapture"]) {
  send("pointerdown", 1, 80, 80);
  send(type, 1);
  send("pointerup", 1, 80, 80);
}
assert.deepEqual(calls, []);

for (const options of [
  { pointerType: "mouse", button: 2 },
  { pointerType: "mouse", shiftKey: true },
  { pointerType: "touch" },
]) {
  view.dataset.drag = options.pointerType === "touch" ? "orbit" : "pan";
  send("pointerdown", 1, 150, 150, options);
  send("pointermove", 1, 175, 140, options);
  send("pointerup", 1, 175, 140, options);
  assert.deepEqual(calls.splice(0), [["orbit", [150, 150], 25, -10]]);
}
console.log("Navigation checks passed");
