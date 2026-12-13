const $ = (id) => document.getElementById(id);
const normalize = (s) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

export function searchBox({
  presets,
  otherRegions,
  switchRegion,
  places,
  runs,
  lifts,
  grades,
  title,
  go,
  select,
  locate,
  refresh,
}) {
  const input = $("search"),
    box = $("results"),
    side = $("side"),
    entries = [],
    seen = new Set();
  const add = (name, kind, action, length = 0, alias = "") => {
    // Also match German transliterations such as "Chaeserrugg".
    const lower = name.toLowerCase();
    const alternate = lower.replaceAll("ä", "ae").replaceAll("ö", "oe").replaceAll("ü", "ue");
    entries.push({
      name,
      kind,
      action,
      length,
      alias: normalize(alias),
      key: normalize(name + " " + kind),
      alternate: alternate === lower ? "" : normalize(alternate),
    });
  };
  presets.forEach(([name], i) => add(name, "View", () => go(i)));
  for (const region of otherRegions)
    add(region.name, "Region", () => switchRegion(region));
  for (const p of places) {
    const [x, z, name, k, c] = p;
    if (k === "housenumber" || seen.has(name) || !name) continue;
    seen.add(name);
    const kind =
      {
        place: "Place",
        mountain_peak: "Mountain",
        water_name: "Water",
        transportation_name: "Route",
        poi: "Landmark",
      }[k] || "Place";
    add(name, kind, () =>
      locate({ x, z, name, kind, w: 0, h: 0, place: true }),
    );
  }
  for (const a of [...runs, ...lifts]) {
    const kind = a.isLift ? "Lift" : grades[a.d] + " piste";
    const unit = a.a ? (a.l / 10000).toFixed(1) + " ha" : a.l + " m";
    add(title(a), kind + " · " + unit, () => select(a), a.a ? 0 : a.l, a.n);
  }
  let cursor = -1,
    items = [];
  function close() {
    side.classList.remove("searching");
    box.hidden = true;
    input.value = "";
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
    $("cancel").hidden = true;
    input.nextElementSibling.hidden = false;
    input.blur();
    refresh();
  }
  function choose(i) {
    const item = items[i];
    if (!item) return;
    close();
    item.action();
  }
  function point(i) {
    cursor = i;
    for (const [ix, button] of Array.from(box.children).entries())
      button.setAttribute("aria-selected", ix === i);
    if (i >= 0) {
      input.setAttribute("aria-activedescendant", "match-" + i);
      box.children[i]?.scrollIntoView({ block: "nearest" });
    }
  }
  function update() {
    const q = normalize(input.value),
      words = q.split(/\s+/);
    const score = (e) =>
      (e.kind === "View" && (e.key.startsWith(q) || e.alternate.startsWith(q))) ||
      (e.kind === "Region" && (e.key === q + " region" || e.alternate === q))
        ? 6
        : e.alias === q
          ? 5
          : e.alias.startsWith(q)
            ? 4
            : e.key.startsWith(q)
              ? 3
              : e.alias.includes(q)
                ? 2
                : 1;
    items = q
      ? entries
          .filter((e) => words.every((s) => e.key.includes(s) || e.alternate.includes(s)))
          .sort((a, b) => score(b) - score(a) || b.length - a.length)
          .slice(0, 80)
      : entries.slice(0, presets.length);
    side.classList.add("searching");
    box.hidden = false;
    box.replaceChildren();
    input.setAttribute("aria-expanded", "true");
    input.nextElementSibling.hidden = true;
    $("cancel").hidden = false;
    for (const [i, e] of items.entries()) {
      const b = document.createElement("button"),
        label = document.createElement("span"),
        tag = document.createElement("small");
      b.id = "match-" + i;
      b.setAttribute("role", "option");
      b.tabIndex = -1;
      label.textContent = e.name;
      tag.textContent = e.kind;
      b.append(label, tag);
      b.onclick = () => choose(i);
      box.appendChild(b);
    }
    if (!items.length) {
      const p = document.createElement("p");
      p.textContent = "No matches. Try a village or piste number.";
      box.appendChild(p);
    }
    box.scrollTop = 0;
    point(-1);
    refresh();
  }
  input.oninput = update;
  input.onfocus = update;
  input.onkeydown = (e) => {
    e.stopPropagation();
    if (e.key === "Escape" || e.key === "Tab") close();
    if (items.length && ["ArrowDown", "ArrowUp", "Enter"].includes(e.key)) {
      e.preventDefault();
      if (e.key === "Enter") choose(Math.max(cursor, 0));
      else
        point(
          (cursor +
            (e.key === "ArrowDown" ? 1 : cursor < 0 ? 0 : -1) +
            items.length) %
            items.length,
        );
    }
  };
  $("cancel").onclick = close;
  document.addEventListener("pointerdown", (e) => {
    if (!box.hidden && !$("find").contains(e.target)) close();
  });
  document.addEventListener("keydown", (e) => {
    if (
      e.key === "/" &&
      !document.querySelector("dialog[open]") &&
      e.target !== input
    ) {
      e.preventDefault();
      input.focus();
    }
  });
}

export function profile(a, height, fmt) {
  const container = $("profile");
  container.hidden = !a?.p || a.a;
  if (container.hidden) return;
  const pts = [];
  let length = 0;
  for (let i = 2; i < a.p.length; i += 2) {
    const x = a.p[i - 2],
      z = a.p[i - 1],
      dx = a.p[i] - x,
      dz = a.p[i + 1] - z,
      segment = Math.hypot(dx, dz),
      steps = Math.max(1, Math.ceil(segment / 10));
    for (let j = i === 2 ? 0 : 1; j <= steps; j++) {
      const t = j / steps;
      pts.push([length + t * segment, height(x + dx * t, z + dz * t)]);
    }
    length += segment;
  }
  if (!length) {
    container.hidden = true;
    return;
  }
  const first = pts[0][1],
    last = pts.at(-1)[1];
  const rev = a.isLift ? first > last : first < last;
  if (rev) pts.reverse();
  const low = Math.min(...pts.map((p) => p[1])),
    high = Math.max(...pts.map((p) => p[1]));
  const canvas = $("chart"),
    ctx = canvas.getContext("2d");
  canvas.width = 660;
  canvas.height = 140;
  ctx.lineWidth = 4;
  ctx.lineJoin = "round";
  const gradient = ctx.createLinearGradient(0, 0, 0, 140);
  gradient.addColorStop(0, "#74ebd074");
  gradient.addColorStop(1, "#74ebd003");
  ctx.beginPath();
  pts.forEach(([d, y], i) => {
    const u = 660 * (rev ? 1 - d / length : d / length),
      v = 126 - (112 * (y - low)) / Math.max(1, high - low);
    if (!i) ctx.moveTo(u, v);
    else ctx.lineTo(u, v);
  });
  ctx.strokeStyle = "#74ebd0";
  ctx.stroke();
  ctx.lineTo(660, 140);
  ctx.lineTo(0, 140);
  ctx.closePath();
  ctx.fillStyle = gradient;
  ctx.fill();
  $("drop").textContent =
    fmt(Math.abs(last - first)) + " m " + (a.isLift ? "gain" : "drop");
  $("startHeight").textContent = fmt(pts[0][1]) + " m";
  $("endHeight").textContent = fmt(pts.at(-1)[1]) + " m";
  canvas.setAttribute(
    "aria-label",
    "Terrain along the mapped line, from " +
      $("startHeight").textContent +
      " to " +
      $("endHeight").textContent,
  );
}
