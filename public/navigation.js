// At shallow viewing angles the ray through a finger can cross the horizon.
// Translate at the target's scale, rotating and zooming around the pinch
// midpoint in map coordinates. This stays finite even over empty sky.
export function groundTransform(start, u, v, dist, angle, focalLength) {
  const [px, pz] = start.point ?? [start.x, start.z];
  const ratio = dist / start.dist;
  const x = (start.x - px) * ratio, z = (start.z - pz) * ratio;
  const dx = (u - start.u) * dist / focalLength;
  const dz = (v - start.v) * dist / (focalLength * Math.sin(start.tilt));
  const yaw = start.yaw + angle;
  return {
    x: px + x * Math.cos(angle) + z * Math.sin(angle)
      - dx * Math.cos(yaw) - dz * Math.sin(yaw),
    z: pz - x * Math.sin(angle) + z * Math.cos(angle)
      + dx * Math.sin(yaw) - dz * Math.cos(yaw),
  };
}

// Use one baseline for the whole gesture. Browsers report the fingers of a
// pinch separately, sometimes several times between rendered frames.
function pose(points) {
  const [a, b] = points.values();
  if (!b) return { u: a.u, v: a.v };
  const dx = b.u - a.u, dy = b.v - a.v;
  return {
    u: (a.u + b.u) / 2,
    v: (a.v + b.v) / 2,
    span: Math.max(16, Math.hypot(dx, dy)),
    angle: Math.atan2(dy, dx),
  };
}

export function bindGestures(view, { begin, move, orbit, tap, hover }) {
  const points = new Map();
  let start, camera, dragged, rotating, threshold, turn;

  function rebase() {
    start = pose(points);
    camera = begin(start.u, start.v);
    turn = 0;
  }

  view.onpointerdown = (e) => {
    view.setPointerCapture(e.pointerId);
    points.set(e.pointerId, { u: e.clientX, v: e.clientY });
    dragged = points.size > 1;
    rotating = !dragged && (e.button === 2 ||
      (e.button === 0 && (e.shiftKey || view.dataset.drag === "orbit")));
    threshold = e.pointerType === "touch" ? 7 : 3;
    rebase();
  };

  view.onpointermove = (e) => {
    const point = points.get(e.pointerId);
    if (!point) {
      if (!points.size && e.pointerType === "mouse") hover(e.clientX, e.clientY);
      return;
    }
    point.u = e.clientX;
    point.v = e.clientY;
    const now = pose(points);
    if (!dragged && Math.hypot(now.u - start.u, now.v - start.v) < threshold)
      return;
    dragged = true;
    if (rotating) {
      orbit(camera, now.u - start.u, now.v - start.v);
      return;
    }
    if (now.span) {
      // Ignore small twists during a pinch. Unwrap angles at ±π.
      const delta = now.angle - start.angle - turn;
      turn += Math.atan2(Math.sin(delta), Math.cos(delta));
    }
    const angle = Math.sign(turn) * Math.max(0, Math.abs(turn) - 0.09);
    move(camera, now.u, now.v, now.span ? start.span / now.span : 1, angle);
  };

  function release(e) {
    if (!points.delete(e.pointerId)) return;
    if (points.size) rebase();
    else if (!dragged && e.type === "pointerup" && e.button === 0 &&
      Math.hypot(e.clientX - start.u, e.clientY - start.v) < threshold)
      tap(e.clientX, e.clientY);
  }
  view.onpointerup = view.onpointercancel = view.onlostpointercapture = release;
  view.oncontextmenu = (e) => e.preventDefault();
}
