import { winterShader, winterTextures } from "./winter-terrain.js";
import { dataPath, regionFor, regionLink, regions } from "./regions.js";
import { catalogue, footprintDetails, historyControls, sourceName } from "./avalanches.js";
import { icons } from "./icons.js";
import { profile, searchBox } from "./explorer.js";
import { bindGestures, groundTransform } from "./navigation.js";
icons();

const $ = (id) => document.getElementById(id);
$("retry").onclick = () => location.reload();
const fail = (e) => {
  $("splash").hidden = false;
  $("retry").hidden = false;
  document.querySelector("progress").hidden = true;
  $("status").textContent = /webgl/i.test(e.message)
    ? "Enable WebGL in your browser to view the 3D map."
    : "Could not load the map. Check your connection and try again.";
  console.error(e);
};
async function boot() {
  const T = THREE,
    view = $("scene"),
    hud = $("labels"),
    pen = hud.getContext("2d"),
    side = $("side"),
    V = T.Vector3;

  const region = regionFor(new URL(location.href));
  const picker = $("region");
  const switchRegion = (next) => location.assign(regionLink(location.href, next));
  for (const { id, name } of regions) picker.add(new Option(name, id));
  picker.value = region.id;
  picker.onchange = () => switchRegion(regions[picker.selectedIndex]);
  window.addEventListener("pageshow", () => (picker.value = region.id));
  document.title = region.name + " · 3D Ski Atlas";
  view.setAttribute("aria-label", "3D ski map of " + region.name);
  $("loadingRegion").textContent = $("regionName").textContent = region.name;
  $("canton").textContent = region.canton ?? "Graubünden";
  $("cantonalCredit").hidden = region.data !== "walensee" && region.id !== "laax";
  const hasModel = region.terrain !== "none";
  $("terrain").disabled = !hasModel;
  $("terrain").closest("label").hidden = !hasModel;
  $("noModel").hidden = hasModel;

  const renderer = new T.WebGLRenderer({
    canvas: view,
    antialias: true,
    alpha: false,
    powerPreference: "high-performance",
    preserveDrawingBuffer: false,
  });
  renderer.outputColorSpace = T.SRGBColorSpace;
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(36, 1, 3, 145000),
    ray = new T.Raycaster(),
    world = new T.Group();
  scene.add(world);
  scene.background = new T.Color(0xdfe9ef);
  const lim = (n, a, b) => Math.max(a, Math.min(n, b)),
    fmt = (x) => Math.round(x).toLocaleString("en-US"),
    yes = (id) => $(id).checked,
    landscape = matchMedia("(min-width: 540px) and (max-height: 540px)"),
    small = () => innerWidth <= 830 || landscape.matches;
  if (small()) side.classList.add("fold");
  const bar = document.querySelector("progress");
  async function loadAsset(name, mode = "json") {
    const response = await fetch(dataPath(region) + name);
    if (!response.ok)
      throw Error("Loading " + name + " failed (" + response.status + ")");
    let value;
    if (mode === "binary") {
      value = await new Response(
        response.body.pipeThrough(new DecompressionStream("gzip")),
      ).arrayBuffer();
    } else if (mode === "image") {
      const img = new Image();
      img.src = URL.createObjectURL(await response.blob());
      try {
        await img.decode();
      } finally {
        URL.revokeObjectURL(img.src);
      }
      value = new T.Texture(img);
      value.flipY = false;
      value.needsUpdate = true;
      value.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    } else value = await response.json();
    return value;
  }
  async function asset(name, mode) {
    const value = await loadAsset(name, mode);
    bar.value++;
    if (bar.value === bar.max)
      $("status").textContent = "Drawing terrain and ski routes…";
    return value;
  }
  const [
    runs,
    lifts,
    spot,
    aerial,
    wet,
    reference,
    register,
    places,
    elev,
    buildings,
    trees,
    relief,
    cover,
    streets,
    ways,
  ] = await Promise.all([
    ...["runs", "lifts", "paths", "aerial", "wet", "reference", "register", "labels"]
      .map((name) => asset(name + ".json")),
    ...["dem.bin", "buildings.bin", "trees.bin"].map((f) => asset(f, "binary")),
    ...["relief.jpg", "surface.webp", "roads.png"].map((f) =>
      asset(f, "image"),
    ),
    asset("ways.bin", "binary"),
  ]);
  $("ungraded").hidden = !runs.some((run) => run.d === "unknown");
  const heights = new Int16Array(elev);
  let lowest = Infinity, highest = -Infinity;
  for (let i = 0; i < heights.length; i++) {
    if (i % 2501) heights[i] += heights[i - 1];
    lowest = Math.min(lowest, heights[i] * 0.2);
    highest = Math.max(highest, heights[i] * 0.2);
  }
  function height(x, z) {
    x = lim(x / 8, 0, 2499.999);
    z = lim(z / 8, 0, 2499.999);
    const a = x | 0,
      b = z | 0,
      i = b * 2501 + a,
      X = x - a,
      Z = z - b;
    return (
      ((heights[i] * (1 - X) + heights[i + 1] * X) * (1 - Z) +
        (heights[i + 2501] * (1 - X) + heights[i + 2502] * X) * Z) *
      0.2
    );
  }
  const layer = document.createElement("canvas"),
    N = small() ? 2048 : 4096;
  layer.width = layer.height = N;
  const ink = layer.getContext("2d"),
    paint = new T.CanvasTexture(layer);
  paint.flipY = false;
  paint.anisotropy = 4;
  const localRoads = JSON.parse(new TextDecoder().decode(ways));
  for (const a of localRoads) {
    const v = a[1];
    let l = 20000,
      r = 0,
      t = 20000,
      b = 0;
    for (let i = 0; i < v.length; i += 2) {
      l = Math.min(l, v[i]);
      r = Math.max(r, v[i]);
      t = Math.min(t, v[i + 1]);
      b = Math.max(b, v[i + 1]);
    }
    a.push(l, t, r, b);
  }
  const lens = document.createElement("canvas");
  lens.width = lens.height = 2048;
  const detail = lens.getContext("2d"),
    local = new T.CanvasTexture(lens);
  local.flipY = false;
  local.anisotropy = 4;
  let locX = -5000,
    locZ = -5000,
    extent = 0,
    localWidth = 0;
  function redrawDetail() {
    if (dist > 4500) {
      uni.bounds.value.z = 0;
      return;
    }
    const span =
      dist < 650 ? 1280 : dist < 1500 ? 3000 : dist < 2600 ? 5100 : 8000;
    uni.bounds.value.z = extent;
    if (
      !dirty &&
      span === extent &&
      Math.abs(x - locX) < span * 0.18 &&
      Math.abs(z - locZ) < span * 0.18 &&
      Math.abs(lastWidth - localWidth) < 1.5
    )
      return;
    extent = span;
    locX = x;
    locZ = z;
    localWidth = lastWidth;
    const u = x - span / 2,
      v = z - span / 2,
      s = 2048 / span;
    uni.bounds.value.set(u, v, span);
    const d = detail;
    d.resetTransform();
    d.clearRect(0, 0, 2048, 2048);
    d.setTransform(s, 0, 0, s, -u * s, -v * s);
    d.lineCap = "round";
    d.lineJoin = "round";
    if (yes("roads")) {
      const batches = {};
      for (const [k, p, l, t, r, b] of localRoads) {
        if (r < u || b < v || l > u + span || t > v + span) continue;
        const path = (batches[k] ??= new Path2D());
        path.moveTo(p[0], p[1]);
        for (let i = 2; i < p.length; i += 2) path.lineTo(p[i], p[i + 1]);
        if (k === "water") path.closePath();
      }
      function stroke(k, c, w, dash = []) {
        if (batches[k]) {
          d.setLineDash(dash);
          d.strokeStyle = c;
          d.lineWidth = w;
          d.stroke(batches[k]);
        }
      }
      if (batches.water) {
        d.fillStyle = "#4cabc3";
        d.fill(batches.water);
      }
      stroke("stream", "#4593b2bd", 1.6);
      stroke("river", "#439ab5", 5);
      stroke("footway", "#887970ae", 1.4, [3, 2]);
      stroke("path", "#765d458c", 1.4, [2, 2]);
      stroke("trail", "#8052429f", 1.5, [3, 2]);
      stroke("track", "#98897cbb", 2.3);
      const streets = [
        ["minor", 4.5],
        ["service", 3.5],
        ["tertiary", 5.8],
        ["secondary", 7],
        ["primary", 8],
      ];
      for (const [k, w] of streets) stroke(k, "#6b777d", w + 1.4);
      for (const [k, w] of streets)
        stroke(k, w > 5.9 ? "#f9d793" : "#fbf8ef", w);
      stroke("rail", "#343f48", 3);
      stroke("rail", "#f9f8f4", 1.25, [5, 5]);
      d.setLineDash([]);
    }
    drawFeatures(d, Math.min(lastWidth, Math.max(2.5, dist * 0.0036)));
    local.needsUpdate = true;
  }

  const uni = {
    ...winterTextures(T, heights, renderer.capabilities.isWebGL2),
    bounds: { value: new T.Vector3() },
    nearMap: { value: local },
    relief: { value: relief },
    cover: { value: cover },
    streets: { value: streets },
    paint: { value: paint },
    avalancheMap: { value: null },
    showTerrain: { value: false },
    road: { value: 1 },
    wood: { value: 1 },
    bld: { value: 1 },
    haze: { value: 1 },
  };
  const landMat = new T.ShaderMaterial({
    uniforms: uni,
    vertexShader: `
varying vec2 at;varying float dist, altitude;
void main(){
 altitude=position.y;
 at=position.xz/20000.;
 vec4 p=modelViewMatrix*vec4(position,1.);
 dist=-p.z;
 gl_Position=projectionMatrix*p;
}`,
    fragmentShader: `
uniform sampler2D relief,cover,streets,paint,nearMap;uniform vec3 bounds;
uniform sampler2D avalancheMap;
uniform bool showTerrain;
uniform float road,wood,bld,haze;
varying vec2 at;varying float dist, altitude;
${winterShader(renderer.capabilities.isWebGL2)}
void main(){
 float b=texture2D(relief,at).r;
 vec3 land=winterSurface(at,altitude,b,texture2D(cover,at).rgb);
 if(showTerrain){
   vec2 zones=texture2D(avalancheMap,at).${renderer.capabilities.isWebGL2 ? "rg" : "ra"};
   vec3 tint=zones.r*vec3(.83,.16,.56)+zones.g*vec3(.03,.68,.78);
   land=land*(1.-.69*(zones.r+zones.g))+.69*tint*(.69+.36*b);
 }
 vec3 base=land;vec4 r=texture2D(streets,at);
 land=mix(land,r.rgb*(.81+.22*b),r.a*road);
 vec4 m=texture2D(paint,at);
 land=mix(land,m.rgb*(.82+.24*b),m.a);
 if(bounds.z>0.){
 vec2 p=(at*20000.-bounds.xy)/bounds.z;
 vec4 m2=texture2D(nearMap,p);
 vec2 off=abs(p-.5);
 land=mix(land,mix(base,m2.rgb*(.86+.18*b),m2.a),1.-smoothstep(.43,.497,max(off.x,off.y)));
}
gl_FragColor=vec4(mix(land,vec3(.86,.915,.96),smoothstep(0.,1.,(dist-haze*.76)/14000.)*.42),1.);
}`,
    side: T.DoubleSide,
  });
  let res = 0,
    ground;
  function terrain(step) {
    if (step === res) return;
    res = step;
    if (ground) {
      ground.geometry.dispose();
      world.remove(ground);
    }
    const n = 2500 / step,
      geo = new T.PlaneGeometry(20000, 20000, n, n),
      v = geo.attributes.position;
    for (let z = 0, i = 0; z <= n; z++)
      for (let x = 0; x <= n; x++, i++)
        v.setXYZ(
          i,
          x * step * 8,
          heights[(z * 2501 + x) * step] * 0.2,
          z * step * 8,
        );
    geo.deleteAttribute("normal");
    geo.deleteAttribute("uv");
    geo.computeBoundingSphere();
    ground = new T.Mesh(geo, landMat);
    world.add(ground);
  }
  terrain(4);
  const rock = new T.MeshBasicMaterial({ color: 0x668093, side: T.DoubleSide });
  for (let edge = 0; edge < 4; edge++) {
    const xyz = [],
      ix = [];
    for (let a = 0; a <= 20000; a += 32) {
      const x = edge < 2 ? a : edge === 2 ? 0 : 20000,
        z = edge < 2 ? edge * 20000 : a,
        k = xyz.length / 3;
      xyz.push(x, height(x, z), z, x, Math.min(650, lowest - 100), z);
      if (a) ix.push(k - 2, k - 1, k, k, k - 1, k + 1);
    }
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(xyz, 3));
    g.setIndex(ix);
    world.add(new T.Mesh(g, rock));
  }
  const posAttr = (g, array) =>
    g.setAttribute("position", new T.BufferAttribute(array, 3));
  const groupB = new T.Group(),
    groupF = new T.Group();
  scene.add(groupB, groupF);
  const buildingMat = new T.ShaderMaterial({
    side: T.DoubleSide,
    vertexShader: `
attribute float roof; varying float isRoof;varying vec3 loc;
void main(){loc=position;isRoof=roof;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec3 loc;varying float isRoof;
void main(){vec3 n=normalize(cross(dFdx(loc),dFdy(loc)));
float L=dot(n,normalize(vec3(-.62,.68,-.52)));
vec3 c=mix(vec3(.84,.794,.69),vec3(.365,.43,.50),isRoof);
gl_FragColor=vec4(c*(.87+.37*L)+max(n.y,0.)*.105,1.);}`,
  });
  function houses() {
    const data = new Uint16Array(buildings);
    for (let i = 0; i < data.length; ) {
      const tile = data[i];
      let j = i,
        n = 0;
      while (j < data.length && data[j] === tile) {
        n += data[j + 2];
        j += 3 + data[j + 2] * 3;
      }
      const verts = new Float32Array(n * 3),
        roof = new Uint8Array(n);
      for (let l = 0; i < j; ) {
        const type = data[i + 1],
          count = data[i + 2];
        i += 3;
        for (let t = 0; t < count; t++, i += 3, l++) {
          verts[l * 3] = data[i] / 3;
          verts[l * 3 + 1] = data[i + 2] / 10;
          verts[l * 3 + 2] = data[i + 1] / 3;
          roof[l] = type;
        }
      }
      const g = new T.BufferGeometry();
      posAttr(g, verts);
      g.setAttribute("roof", new T.BufferAttribute(roof, 1));
      const m = new T.Mesh(g, buildingMat);
      m.userData.tile = tile;
      groupB.add(m);
    }
  }
  houses();
  const treeMat = new T.ShaderMaterial({
    side: T.DoubleSide,
    vertexShader: `
attribute vec4 trunk;varying vec2 uvv;varying float seed;
void main(){
 vec4 p=modelViewMatrix*vec4(trunk.xyz,1.);
 seed=fract(trunk.x*.3125+trunk.z*.0793);
 uvv=position.xy;
 p.x+=position.x*trunk.w*(.145+.075*seed);
 p.y+=position.y*trunk.w*(.92+.06*seed);
 p.z+=position.y*trunk.w*.39;
 gl_Position=projectionMatrix*p;
}`,
    fragmentShader: `
varying vec2 uvv;varying float seed;
void main(){
 float y=uvv.y;float x=uvv.x;
 float tier=fract(y*7.+seed*.4);
 float edge=(1.-y)*(.77+.27*(1.-tier))+.045+.044*sin(127.*y+seed*100.);
 if(abs(x)>edge||y<.065&&abs(x)>.065)discard;
 float l=.22+.31*seed+.22*y-.16*x+.11*tier;
 vec3 leaf=mix(vec3(.025,.085,.095),vec3(.31,.47,.44),l);
 leaf+=vec3(.17,.18,.21)*smoothstep(.6,1.,tier)*(.85-x*.5);
 if(y<.065)leaf=vec3(.22,.18,.13);
 gl_FragColor=vec4(leaf,1.);
}`,
  });
  function forest() {
    const a = new Uint16Array(trees);
    const tile = (i) =>
      Math.floor(a[i] / 500) + 40 * Math.floor(a[i + 1] / 500);
    for (let i = 0; i < a.length; ) {
      const id = tile(i);
      let j = i;
      while (j < a.length && tile(j) === id) j += 3;
      const g = new T.InstancedBufferGeometry(),
        v = new Float32Array(((j - i) / 3) * 4);
      for (let k = 0; i < j; i += 3, k += 4) {
        const x = a[i] + 0.5,
          z = a[i + 1] + 0.5;
        v[k] = x;
        v[k + 1] = height(x, z) - 1.5;
        v[k + 2] = z;
        v[k + 3] = a[i + 2];
      }
      posAttr(g, new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]));
      g.setIndex([0, 1, 2, 0, 2, 3]);
      g.setAttribute("trunk", new T.InstancedBufferAttribute(v, 4));
      g.instanceCount = v.length / 4;
      const m = new T.Mesh(g, treeMat),
        x = (id % 40) * 500 + 250,
        z = Math.floor(id / 40) * 500 + 250;
      m.userData = { x, z };
      g.boundingSphere = new T.Sphere(new V(x, height(x, z), z), 700);
      groupF.add(m);
    }
  }
  forest();
  const zones = [];
  for (let z = 0; z < 10; z++)
    for (let x = 0; x < 10; x++) {
      const tile = { x: x * 2000 + 1000, z: z * 2000 + 1000, meshes: [] };
      zones.push(tile);
    }
  function patch(tile, high) {
    if (!tile.meshes[+high]) {
      const size = high ? 250 : 50,
        step = 2000 / size,
        len = size + 1;
      const a = new Float32Array(len * len * 3 + len * 4 * 6),
        idx = new Uint16Array(size * size * 6 + size * 4 * 6);
      let i = 0,
        k = 0;
      for (let j = 0; j <= size; j++)
        for (let u = 0; u <= size; u++) {
          const x = tile.x - 1000 + u * step,
            z = tile.z - 1000 + j * step;
          a[i++] = x;
          a[i++] = height(x, z);
          a[i++] = z;
          if (j && u) {
            const b = j * len + u;
            idx.set([b - len - 1, b - 1, b - len, b - len, b - 1, b], k);
            k += 6;
          }
        }
      for (let side = 0; side < 4; side++)
        for (let j = 0; j < len; j++) {
          const b = [j, size * len + j, j * len, j * len + size][side] * 3,
            t = i / 3;
          for (let drop of [0, 75]) {
            a[i++] = a[b];
            a[i++] = a[b + 1] - drop;
            a[i++] = a[b + 2];
          }
          if (j) {
            idx.set([t - 2, t - 1, t, t, t - 1, t + 1], k);
            k += 6;
          }
        }
      const g = new T.BufferGeometry();
      posAttr(g, a);
      g.setIndex(new T.BufferAttribute(idx, 1));
      const m = new T.Mesh(g, landMat);
      world.add(m);
      tile.meshes[+high] = m;
    }
    tile.meshes.forEach((m, i) => (m.visible = i === +high));
  }
  const [home, ...destinations] = region.views;
  const presets = [
    home,
    ["Full region · 20 × 20 km", 10000, 10000, 28200, 0, 1.33],
    ...destinations,
  ];
  function preset(i) {
    if (i === 0 && region.portrait && innerWidth < innerHeight)
      return [home[0], ...region.portrait];
    return presets[i];
  }
  let [, x, z, dist, yaw, tilt] = preset(0),
    chosen = null,
    w = 0,
    h = 0,
    ratio = 1,
    lastWidth = 0,
    flying = 0;
  const colors = {
    easy: "#096deb",
    novice: "#096deb",
    intermediate: "#df123c",
    advanced: "#172330",
    freeride: "#e49d00",
    unknown: "#8448af",
  };
  const grades = {
    easy: "Easy",
    novice: "Beginner",
    intermediate: "Intermediate",
    advanced: "Advanced",
    freeride: "Freeride",
    unknown: "Ungraded",
  };
  const title = (e) =>
    [e.r, e.n].filter(Boolean).join(" · ") ||
    (e.isLift
      ? "Unnamed lift"
      : grades[e.d] + (e.a ? " piste area" : " piste segment"));
  function path(e) {
    const p = new Path2D(),
      paths = e.polys ? e.polys.flat() : [e.p];
    let l = 2e4,
      r = 0,
      t = 2e4,
      b = 0;
    for (const arr of paths) {
      for (let i = 0; i < arr.length; i += 2) {
        const a = arr[i],
          c = arr[i + 1];
        l = Math.min(l, a);
        r = Math.max(r, a);
        t = Math.min(t, c);
        b = Math.max(b, c);
        if (i === 0) p.moveTo(a, c);
        else p.lineTo(a, c);
      }
      if (e.a || e.polys) p.closePath();
    }
    e.path = p;
    e.x = (l + r) / 2;
    e.z = (t + b) / 2;
    e.w = r - l;
    e.h = b - t;
  }
  const records = catalogue(spot, aerial, wet, reference, register);
  const footprints = historyControls(records, clear, show);
  for (const list of [runs, lifts, records.all])
    list.forEach((e, i) => {
      e.isLift = list === lifts;
      e.index = i;
      path(e);
    });
  let dirty = true;
  function overlay() {
    const width = lim(dist * 0.0036, 7, 76),
      unit = 20000 / N;
    if (!dirty && Math.abs(lastWidth - width) < Math.max(width * 0.25, 2))
      return;
    dirty = false;
    lastWidth = width;
    ink.resetTransform();
    ink.clearRect(0, 0, N, N);
    ink.scale(1 / unit, 1 / unit);
    ink.lineJoin = "round";
    ink.lineCap = "round";
    drawFeatures(ink, width);
    ink.resetTransform();
    paint.needsUpdate = true;
  }
  function drawFeatures(ink, width) {
    if (uni.showTerrain.value && outsideModel) {
      ink.save();
      ink.fillStyle = "#293e5426";
      ink.fill(outsideModel);
      ink.lineWidth = width * 0.48;
      ink.strokeStyle = "#354659";
      ink.setLineDash([width * 1.5, width]);
      ink.stroke(outsideModel);
      ink.restore();
    }
    if (yes("ava")) {
      ink.fillStyle = "rgba(255,102,42,.72)";
      ink.strokeStyle = "#d74217";
      ink.lineWidth = Math.max(3, width * 0.24);
      for (const a of footprints.rows) {
        ink.globalAlpha = a.evidence === "vermutet" ? 0.48 : 1;
        ink.fill(a.path, "evenodd");
        ink.stroke(a.path);
      }
      ink.globalAlpha = 1;
    }
    if (yes("ski")) {
      for (const e of runs)
        if (e.a) {
          ink.fillStyle = colors[e.d] + "79";
          ink.fill(e.path);
        }
      ink.lineWidth = width * 1.58;
      ink.strokeStyle = "rgba(255,255,255,.88)";
      for (const e of runs) if (!e.a) ink.stroke(e.path);
      for (const e of runs) {
        ink.lineWidth = e.a ? width * 0.24 : width;
        ink.strokeStyle = colors[e.d];
        ink.stroke(e.path);
      }
    }
    if (yes("lift")) {
      for (const e of lifts) {
        ink.lineWidth = width * 0.86;
        ink.strokeStyle = "#ffffffce";
        ink.stroke(e.path);
        ink.setLineDash([width * 1.7, width * 0.9]);
        ink.strokeStyle = "#262e36";
        ink.lineWidth = width * 0.48;
        ink.stroke(e.path);
        ink.setLineDash([]);
        if (e.l < 240) continue;
        for (const i of [0, e.p.length - 2]) {
          ink.beginPath();
          ink.arc(e.p[i], e.p[i + 1], width * 0.92, 0, Math.PI * 2);
          ink.fillStyle = "#253443";
          ink.fill();
        }
      }
    }
    if (chosen?.path) {
      ink.strokeStyle = "#104757";
      ink.lineWidth = width * 1.92;
      ink.stroke(chosen.path);
      ink.strokeStyle = "#20f2db";
      ink.lineWidth = width * 1.13;
      ink.stroke(chosen.path);
      if (chosen.polys || chosen.a) {
        ink.fillStyle = "#1beccd95";
        ink.fill(chosen.path, "evenodd");
      }
    }
  }
  function aim(X, Y) {
    ray.setFromCamera(new T.Vector2((2 * X) / w - 1, 1 - (2 * Y) / h), camera);
  }
  function pick(X, Y) {
    aim(X, Y);
    const o = ray.ray.origin,
      d = ray.ray.direction;
    if (d.y >= 0) return;
    const start = Math.max(0, (highest - o.y) / d.y),
      end = (lowest - o.y) / d.y,
      step = Math.max(8, (end - start) / 310);
    for (let t = start; t <= end + step; t += step) {
      const u = o.x + t * d.x,
        v = o.z + t * d.z;
      if (u < 0 || v < 0 || u > 20000 || v > 20000) continue;
      if (o.y + t * d.y <= height(u, v)) {
        let a = t - step,
          b = t;
        for (let i = 0; i < 11; i++) {
          const m = (a + b) / 2;
          if (o.y + m * d.y <= height(o.x + m * d.x, o.z + m * d.z)) b = m;
          else a = m;
        }
        return [o.x + b * d.x, o.z + b * d.z];
      }
    }
  }
  function feature(u, v, cycle = false) {
    ink.lineWidth = Math.max(lastWidth * 1.8, (dist / h) * 10);
    const near = (e) =>
      Math.abs(u - e.x) < e.w / 2 + ink.lineWidth &&
      Math.abs(v - e.z) < e.h / 2 + ink.lineWidth;
    if (yes("ski"))
      for (const e of runs)
        if (!e.a && near(e) && ink.isPointInStroke(e.path, u, v)) return e;
    if (yes("lift"))
      for (const e of lifts)
        if (near(e) && ink.isPointInStroke(e.path, u, v)) return e;
    if (yes("ava")) {
      // Repeated clicks at a shared location step through overlapping outlines.
      let first, next = false;
      for (const e of footprints.rows) {
        if (!near(e) || !ink.isPointInPath(e.path, u, v, "evenodd")) continue;
        if (!cycle || !chosen?.polys || next) return e;
        first ??= e;
        next = e === chosen;
      }
      if (first) return first;
    }
    if (yes("ski"))
      for (const e of runs)
        if (e.a && near(e) && ink.isPointInPath(e.path, u, v)) return e;
  }
  function rank(p) {
    // A lift line and its station can share a name with a village or summit.
    // Keep the original Davos ordering for saved label indices.
    const landmark = region.landmarks.includes(p[2]) &&
      (region.id === "davos" || p[4] === "village" ||
        p[3] === "mountain_peak" || p[3] === "water_name");
    return landmark || (p[3] === "poi" && region.stations?.includes(p[2]))
      ? 0
      : p[4] === "village"
        ? 1
        : p[3] === "mountain_peak" && p[4].includes("peak")
          ? 2
          : p[3] === "water_name"
            ? 4
            : p[3] === "place"
              ? 5
              : p[3] === "poi"
                ? 6
                : p[3] === "housenumber"
                  ? 9
                  : 8;
  }
  places.sort((a, b) => rank(a) - rank(b));
  const project = new V();
  function labels() {
    pen.clearRect(0, 0, w, h);
    if (!yes("names")) return;
    const boxes = [],
      used = new Set();
    if (chosen && !chosen.path) {
      const m = new V(
        chosen.x,
        chosen.roof ?? height(chosen.x, chosen.z),
        chosen.z,
      ).project(camera);
      const X = ((m.x + 1) * w) / 2,
        Y = ((1 - m.y) * h) / 2;
      boxes.push([X - 10, Y - 10, X + 10, Y + 10]);
    }
    for (const el of [
      side,
      $("tools"),
      $("statusBar"),
      $("legal"),
      $("scale"),
    ]) {
      const b = el.getBoundingClientRect();
      if (b.width)
        boxes.push([b.left - 5, b.top - 5, b.right + 5, b.bottom + 5]);
    }
    if (!$("inspect").hidden) {
      const f = $("inspect").getBoundingClientRect();
      boxes.push([f.left, f.top, f.right, f.bottom]);
    }
    function put(u, v, text, style, color) {
      if (
        !text ||
        (used.has(text) && style !== "house") ||
        Math.abs(u - x) > dist * 2.5 ||
        Math.abs(v - z) > dist * 2.5
      )
        return;
      const ht = height(u, v);
      project.set(u, ht + (style === "house" ? 12 : 2), v).project(camera);
      const a = (project.x + 1) * w * 0.5,
        b = (1 - project.y) * h * 0.5;
      if (
        a < 12 ||
        a > w - 12 ||
        b < 24 ||
        b > h - 12 ||
        project.z > 1 ||
        project.z < -1
      )
        return;
      const badge = style === "badge",
        city = style === "town",
        spot = style === "peak" || city;
      pen.font =
        (city
          ? "700 15px"
          : badge
            ? "700 11px"
            : style === "house"
              ? "500 11px"
              : "600 12px") + " -apple-system, BlinkMacSystemFont, sans-serif";
      const half = pen.measureText(text).width * 0.5 + 6,
        j = b - (spot ? 15 : 0),
        rect = [a - half - 4, j - 12, a + half + 4, j + (spot ? 20 : 12)];
      if (
        a < half ||
        a > w - half ||
        boxes.some(
          ([l, t, r, f]) =>
            rect[0] < r && rect[2] > l && rect[1] < f && rect[3] > t,
        )
      )
        return;
      for (let i = 1; i < 25; i++) {
        const k = i / 25;
        if (
          height(
            u + (camera.position.x - u) * k,
            v + (camera.position.z - v) * k,
          ) >
          ht + (camera.position.y - ht) * k + 10
        )
          return;
      }
      boxes.push(rect);
      used.add(text);
      pen.textAlign = "center";
      pen.textBaseline = "middle";
      pen.lineJoin = "round";
      if (badge) {
        pen.beginPath();
        pen.roundRect(a - half, j - 9, half * 2, 18, 9);
        pen.fillStyle = color;
        pen.fill();
        pen.strokeStyle = "#fff";
        pen.lineWidth = 1.5;
        pen.stroke();
        pen.fillStyle = "#fff";
      } else {
        pen.lineWidth = 3;
        pen.strokeStyle = "rgba(255,255,255,.93)";
        pen.strokeText(text, a, j);
        pen.fillStyle = style === "lake" ? "#125575" : "#1a3141";
        if (spot) {
          pen.beginPath();
          if (city) pen.arc(a, b, 3.4, 0, Math.PI * 2);
          else {
            pen.moveTo(a, b - 5);
            pen.lineTo(a + 4, b + 2);
            pen.lineTo(a - 4, b + 2);
            pen.closePath();
          }
          pen.stroke();
          pen.fill();
        }
      }
      pen.fillText(text, a, j);
    }
    for (const p of places) {
      const [u, v, n, k, c, e] = p,
        r = rank(p);
      if (r > 2) break;
      if (k === "water_name" && !yes("roads")) continue;
      if (
        (r === 2 && dist > 8000) ||
        (r === 1 && dist > 17000) ||
        (k === "poi" && !yes("lift"))
      )
        continue;
      put(
        u,
        v,
        k === "mountain_peak" ? n + " · " + fmt(e) + " m" : n,
        k === "water_name" ? "lake" : k === "place" ? "town" : "peak",
      );
    }
    if (yes("ski") && dist < 23000)
      for (const a of runs) {
        if (a.a || !a.r || a.r.length > 5 || a.l < dist * 0.041) continue;
        const k = Math.floor(a.p.length / 4) * 2;
        put(a.p[k], a.p[k + 1], a.r, "badge", colors[a.d]);
      }
    if (dist < 8500)
      for (const p of places) {
        const [u, v, n, k, c] = p,
          r = rank(p);
        if (
          r < 3 ||
          (k === "poi" &&
            ["aerialway", "funicular"].includes(c) &&
            !yes("lift"))
        )
          continue;
        if (
          (r === 9 && (!yes("built") || dist > 550)) ||
          (r === 8 && (!yes("roads") || dist > 1900)) ||
          (r === 6 && dist > 3500) ||
          (r === 5 && dist > 5800) ||
          (k === "water_name" && !yes("roads"))
        )
          continue;
        put(
          u,
          v,
          n,
          k === "housenumber" ? "house" : k === "water_name" ? "lake" : "small",
        );
      }
  }
  let pending = false;
  function mark() {
    const pin = $("pin");
    pin.hidden = !chosen || !!chosen.path;
    if (pin.hidden) return;
    project
      .set(chosen.x, chosen.roof ?? height(chosen.x, chosen.z), chosen.z)
      .project(camera);
    pin.hidden =
      project.z > 1 ||
      project.z < -1 ||
      Math.abs(project.x) > 1 ||
      Math.abs(project.y) > 1;
    pin.style.left = ((project.x + 1) * w) / 2 + "px";
    pin.style.top = ((1 - project.y) * h) / 2 + "px";
  }
  function updateCamera() {
    tilt = lim(tilt, 0.32, 1.567);
    dist = lim(dist, 140, 91000);
    x = lim(x, 0, 20000);
    z = lim(z, 0, 20000);
    const hy = height(x, z),
      e = Math.cos(tilt) * dist;
    camera.position.set(
      x + Math.sin(yaw) * e,
      hy + Math.sin(tilt) * dist,
      z + Math.cos(yaw) * e,
    );
    camera.position.y = Math.max(
      camera.position.y,
      height(camera.position.x, camera.position.z) + Math.min(dist * 0.12, 130),
    );
    camera.lookAt(x, hy, z);
    const shift = landscape.matches ? Math.min(w * 0.12, 100) : small() ? 0 : 115;
    camera.setViewOffset(
      w,
      h,
      -shift,
      !landscape.matches && centred && chosen?.path ? Math.min(h * 0.17, 143) : 0,
      w,
      h,
    );
    camera.updateMatrixWorld();
  }
  function draw() {
    pending = false;
    updateCamera();
    uni.haze.value = dist;
    uni.road.value = +yes("roads");
    uni.wood.value = +yes("wood");
    uni.bld.value = +yes("built");
    groupB.visible = yes("built");
    groupF.visible = yes("wood") && dist < 9250;
    if (groupF.visible)
      for (const m of groupF.children)
        m.visible =
          Math.hypot(m.userData.x - x, m.userData.z - z) <
          Math.max(2100, dist * 1.07);
    ground.visible = dist > 10500;
    for (const t of zones) {
      if (ground.visible) t.meshes.forEach((m) => (m.visible = false));
      else
        patch(
          t,
          Math.hypot(t.x - x, t.z - z) <
            Math.max(2150, Math.min(5300, dist * 0.92 + 1150)),
        );
    }
    const needsDetail = dirty;
    overlay();
    dirty = needsDetail;
    redrawDetail();
    dirty = false;
    renderer.render(scene, camera);
    labels();
    mark();
    syncDrawer();
    $("north").querySelector("svg").style.transform = "rotate(" + yaw + "rad)";
    $("pitch").textContent = tilt > 1.54 ? "3D" : "2D";
    const scale = focalLength() / dist;
    const len =
      [5, 10, 20, 25, 50, 100, 200, 500, 1000, 2000, 5000, 10000]
        .filter((t) => t * scale < 95)
        .pop() || 5;
    $("units").textContent = len >= 1000 ? len / 1000 + " km" : len + " m";
    $("rule").style.width = len * scale + "px";
  }
  function request() {
    if (!pending) {
      pending = true;
      requestAnimationFrame(draw);
    }
  }
  function resize() {
    if (small() && w > 830 && h > 540) side.classList.add("fold");
    w = innerWidth;
    h = innerHeight;
    ratio = Math.min(devicePixelRatio, 2);
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    hud.width = w * ratio;
    hud.height = h * ratio;
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    request();
  }
  function fly(u, v, d, a = yaw, t = tilt) {
    const id = ++flying,
      X = x,
      Z = z,
      D = dist,
      A = yaw,
      T = tilt,
      start = performance.now(),
      swing = Math.atan2(Math.sin(a - A), Math.cos(a - A));
    const dur = matchMedia("(prefers-reduced-motion: reduce)").matches
      ? 0
      : 600;
    function frame(now) {
      if (flying !== id) return;
      const f = dur ? lim((now - start) / dur, 0, 1) : 1,
        k = f * f * (3 - 2 * f);
      x = X + (u - X) * k;
      z = Z + (v - Z) * k;
      dist = D * Math.pow(d / D, k);
      yaw = A + swing * k;
      tilt = T + (t - T) * k;
      request();
      if (f < 1) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }
  function go(i) {
    const [, u, v, d, a, t] = preset(i);
    const reserved = landscape.matches ? 360 : small() ? 0 : 394;
    fly(
      u,
      v,
      d *
        (i === 1
          ? Math.max(
              1.22,
              (1.27 * innerHeight) / Math.max(260, innerWidth - reserved),
            )
          : 1),
      a,
      t,
    );
    if (small()) side.classList.add("fold");
  }
  let centred = false;
  function clear() {
    centred = false;
    chosen = null;
    $("inspect").hidden = true;
    $("event").value = "";
    dirty = true;
    request();
  }
  const terrainSize = 4000;
  let outsideModel;
  if (region.terrain === "partial")
    $("terrainNote").textContent =
      "The dashed line marks the edge of the Graubünden model. " +
      "10-year scenario with forest cover. No live forecast. " +
      "Unshaded areas can still be hazardous.";
  async function loadTerrain() {
    const [buffer, boundary] = await Promise.all([
      loadAsset("avalanche-terrain.bin", "binary"),
      region.terrain === "partial" ? loadAsset("outside.json") : null,
    ]);
    if (boundary) {
      const polygon = { p: boundary, a: true };
      path(polygon);
      outsideModel = polygon.path;
    }
    const data = new Uint8Array(buffer);
    if (data.length !== terrainSize * terrainSize * 2)
      throw Error("Invalid avalanche terrain grid");
    // Separate coverage channels retain both classes at overview zooms.
    const map = new T.DataTexture(
      data,
      terrainSize,
      terrainSize,
      renderer.capabilities.isWebGL2 ? T.RGFormat : T.LuminanceAlphaFormat,
    );
    map.magFilter = T.LinearFilter;
    map.minFilter = renderer.capabilities.isWebGL2
      ? T.LinearMipmapLinearFilter
      : T.LinearFilter;
    map.generateMipmaps = renderer.capabilities.isWebGL2;
    map.needsUpdate = true;
    return map;
  }
  let terrainLoading = false;
  async function syncTerrain() {
    if (!hasModel) {
      // A shared link can explicitly request the model on an unsupported map.
      $("terrain").checked = false;
      return;
    }
    const status = $("terrainStatus");
    if (yes("terrain") && !uni.avalancheMap.value && !terrainLoading) {
      terrainLoading = true;
      status.hidden = false;
      status.textContent = "Loading avalanche terrain…";
      try {
        uni.avalancheMap.value = await loadTerrain();
      } catch (error) {
        console.error(error);
        $("terrain").checked = false;
        status.textContent = "Terrain unavailable. Switch on to retry.";
        request();
        return;
      } finally {
        terrainLoading = false;
      }
    }
    status.hidden = !yes("terrain") || !terrainLoading;
    uni.showTerrain.value = yes("terrain") && !!uni.avalancheMap.value;
    $("terrainKey").hidden = !uni.showTerrain.value;
    if (outsideModel) dirty = true;
    if (chosen && !chosen.path && !chosen.house && !chosen.place)
      $("desc").textContent = pointDescription(chosen);
    request();
  }
  function pointDescription({ x, z }) {
    const coords = "E " + fmt(region.origin[0] + x) + "   N " + fmt(region.origin[1] - z);
    if (!hasModel) return coords + "\nOutside model coverage · Safety unknown";
    if (!uni.showTerrain.value) return coords;
    if (outsideModel && ink.isPointInPath(outsideModel, x, z))
      return coords + "\nOutside model coverage · Safety unknown";
    const cell = (v) => lim(Math.floor(v / 5), 0, terrainSize - 1);
    const i = 2 * (cell(z) * terrainSize + cell(x));
    const data = uni.avalancheMap.value.image.data;
    const zone = data[i]
      ? "Potential avalanche release area"
      : data[i + 1]
        ? "Avalanche flow path or runout"
        : "Unshaded terrain · Safety unknown";
    return coords + "\n10-year scenario · " + zone;
  }
  function centerFeature() {
    if (!chosen) return;
    centred = true;
    const a = chosen;
    const ang = a.polys && a.aspect
      ? Math.PI -
        (["N", "NE", "E", "SE", "S", "SW", "W", "NW"].indexOf(a.aspect) *
          Math.PI) /
          4
      : yaw;
    // Leave room for the folded drawer and map tools on narrow screens.
    const padding = a.polys && small() ? 3.5 : 2.5;
    fly(
      a.x,
      a.z,
      lim(Math.max(a.w, a.h) * padding * Math.max(1, h / w), 480, 19500),
      ang,
      1.05,
    );
  }
  function show(a, focus = false) {
    clear();
    chosen = a;
    if (small()) side.classList.add("fold");
    let titleText, desc, kind;
    if (a.place && !a.polys) {
      kind = a.kind;
      titleText = a.name;
      desc = fmt(height(a.x, a.z)) + " m elevation";
    } else if (a.house) {
      kind = "swissBUILDINGS3D · 3D model";
      titleText = "Building";
      desc =
        "Selected point " +
        fmt(a.roof) +
        " m · Nearby terrain " +
        fmt(height(a.x, a.z)) +
        " m";
    } else if (a.polys) {
      $("ava").checked = true;
      $("event").value = a.key;
      ({ kind, titleText, desc } = footprintDetails(a, fmt));
    } else if (a.p) {
      const lift = a.isLift;
      $(lift ? "lift" : "ski").checked = true;
      kind = lift
        ? a.d.replaceAll("_", " ")
        : grades[a.d] + (a.a ? " · Piste area" : " · Piste segment");
      titleText = title(a);
      let low = 1e5,
        high = 0;
      for (let i = 0; i < a.p.length; i += 2) {
        const b = height(a.p[i], a.p[i + 1]);
        low = Math.min(low, b);
        high = Math.max(high, b);
      }
      desc =
        (a.a
          ? (a.l / 10000).toFixed(2) + " ha"
          : fmt(a.l) + " m mapped length") +
        " · " +
        fmt(low) +
        "–" +
        fmt(high) +
        " m elevation" +
        (a.cut ? "\nSegment clipped to this map." : "");
    } else {
      kind = "Terrain · Swiss grid LV95";
      titleText = fmt(height(a.x, a.z)) + " m elevation";
      desc = pointDescription(a);
    }
    $("title").textContent = titleText;
    $("kind").textContent = kind;
    $("desc").textContent = desc;
    setDetails(true);
    $("inspect").hidden = false;
    profile(a, height, fmt);
    dirty = true;
    request();
    if (focus) centerFeature();
  }
  function syncDrawer() {
    $("drawer").setAttribute("aria-expanded", !side.classList.contains("fold"));
  }
  searchBox({
    presets,
    otherRegions: regions.filter((r) => r !== region),
    switchRegion,
    places,
    runs,
    lifts,
    grades,
    title,
    refresh: request,
    go: (i) => {
      clear();
      go(i);
    },
    select: (a) => show(a, true),
    locate: (a) => {
      show(a);
      fly(a.x, a.z, a.kind === "Mountain" ? 3000 : 1250, yaw, 0.88);
    },
  });
  $("extent").onclick = () => {
    clear();
    go(1);
  };
  $("sourcesButton").onclick = () => $("sources").showModal();
  for (const check of document.querySelectorAll("input[type=checkbox]"))
    check.onchange = () => {
      if (check.id === "terrain") return syncTerrain();
      if (["ski", "lift", "ava"].includes(check.id)) clear();
      dirty = true;
      request();
    };
  function setDetails(open) {
    $("details").hidden = !open;
    $("details").scrollTop = 0;
    $("detailsToggle").setAttribute("aria-expanded", open);
    request();
  }
  $("detailsToggle").onclick = () => setDetails($("details").hidden);
  $("close").onclick = clear;
  $("focus").onclick = centerFeature;
  $("drawer").onclick = () => {
    side.classList.toggle("fold");
    if (small() && !side.classList.contains("fold")) clear();
    request();
  };
  $("credits").onclick = () => $("sources").showModal();
  $("done").onclick = () => $("sources").close();
  $("reset").onclick = () => {
    clear();
    go(0);
  };
  $("north").onclick = () => fly(x, z, dist, 0);
  $("pitch").onclick = () => fly(x, z, dist, yaw, tilt > 1.54 ? 0.7 : 1.567);
  function zoom(f) {
    flying++;
    dist = lim(dist * f, 140, 91000);
    request();
  }
  $("plus").onclick = () => zoom(0.65);
  $("minus").onclick = () => zoom(1.52);
  function focalLength() {
    return h * camera.projectionMatrix.elements[5] / 2;
  }
  function begin(u, v) {
    flying++;
    $("tip").hidden = true;
    updateCamera();
    const point = pick(u, v);
    return { x, z, dist, yaw, tilt, u, v, point };
  }
  function makeRoom() {
    if (!small()) return;
    side.classList.add("fold");
    if (chosen && !$("details").hidden) setDetails(false);
  }
  function move(start, u, v, factor, angle) {
    makeRoom();
    dist = lim(start.dist * factor, 140, 91000);
    yaw = start.yaw + angle;
    const base = groundTransform(start, u, v, dist, angle, focalLength());
    x = base.x;
    z = base.z;
    // At low pitch, following elevation changes can reverse a drag or send
    // the target kilometres away. Ease into terrain correction above 32°.
    const weight = lim((tilt - 0.56) / 0.17, 0, 1);
    if (start.point && weight) {
      // Align the new pointer ray with the grabbed point's horizontal plane,
      // re-estimating eye height as the camera follows the terrain.
      const [px, pz] = start.point, y = height(px, pz);
      for (let i = 0; i < 5; i++) {
        updateCamera();
        aim(u, v);
        const { origin, direction } = ray.ray;
        const blend = weight * lim((-direction.y - 0.36) / 0.24, 0, 1);
        if (!blend) break;
        const t = (y - origin.y) / direction.y;
        if (t <= 0 || t > dist * 3) break;
        const dx = px - origin.x - direction.x * t,
          dz = pz - origin.z - direction.z * t;
        // Damping prevents alternating corrections on steep slopes.
        x += 0.7 * (blend * dx + (1 - blend) * (base.x - x));
        z += 0.7 * (blend * dz + (1 - blend) * (base.z - z));
        if (Math.hypot(dx, dz) < dist * 0.0002) break;
      }
    }
    request();
  }
  bindGestures(view, {
    begin,
    move,
    orbit(start, dx, dy) {
      makeRoom();
      yaw = start.yaw - dx * 0.006;
      tilt = lim(start.tilt + dy * 0.005, 0.32, 1.567);
      request();
    },
    hover(u, v) {
      const at = pick(u, v),
        a = at && feature(...at),
        tip = $("tip");
      tip.hidden = !a;
      if (a) {
        tip.textContent = a.polys
          ? [a.when, sourceName(a), a.hectares].join(" · ")
          : title(a);
        tip.style.left = lim(u + 14, 5, w - tip.offsetWidth - 8) + "px";
        tip.style.top = Math.max(v - 38, 6) + "px";
      }
    },
    tap(u, v) {
      const a = pick(u, v);
      if (a) {
        const over = feature(...a, true);
        const building =
          dist < 2900 &&
          yes("built") &&
          ray.intersectObjects(groupB.children, false)[0];
        if (building) {
          const p = building.point;
          const roof = p.y;
          show({ house: true, x: p.x, z: p.z, w: 0, h: 0, roof });
        } else show(over || { x: a[0], z: a[1], w: 0, h: 0 });
      } else clear();
    },
  });
  view.onpointerleave = () => ($("tip").hidden = true);
  view.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      const u = e.clientX, v = e.clientY;
      const speed = e.deltaMode ? 0.04 : e.ctrlKey ? 0.01 : 0.002;
      move(begin(u, v), u, v, Math.exp(lim(e.deltaY * speed, -0.42, 0.42)), 0);
    },
    { passive: false },
  );
  for (const mode of ["pan", "orbit"]) {
    $(mode).onclick = () => {
      view.dataset.drag = mode;
      $("pan").setAttribute("aria-pressed", mode === "pan");
      $("orbit").setAttribute("aria-pressed", mode === "orbit");
    };
  }
  window.addEventListener("keydown", (e) => {
    if (
      document.querySelector("dialog[open]") ||
      ["SELECT", "INPUT"].includes(e.target.tagName) ||
      e.metaKey ||
      e.ctrlKey
    )
      return;
    if (e.key === "Escape") clear();
    if (e.key === "+" || e.key === "=") zoom(0.7);
    if (e.key === "-") zoom(1.4);
    if (e.key.startsWith("Arrow")) {
      e.preventDefault();
      flying++;
      const dx = e.key === "ArrowLeft" ? 1 : e.key === "ArrowRight" ? -1 : 0,
        dy = e.key === "ArrowUp" ? 1 : e.key === "ArrowDown" ? -1 : 0;
      if (e.shiftKey) {
        yaw -= dx * Math.PI / 18;
        tilt += dy * Math.PI / 36;
      } else {
        const start = { x, z, dist, yaw, tilt, u: 0, v: 0 };
        const target = groundTransform(start, dx * 70, dy * 70, dist, 0, focalLength());
        x = target.x;
        z = target.z;
      }
      request();
    }
  });
  window.addEventListener("resize", resize);
  side.onscroll = request;
  // Append new layers so seven-switch links retain their original meaning.
  const toggles = [
    "ski", "lift", "ava", "built", "wood", "roads", "names", "terrain",
  ];
  function viewLink() {
    const params = new URLSearchParams();
    params.set(
      "camera",
      [x, z, dist, yaw, tilt].map((v) => +v.toFixed(4)).join(","),
    );
    params.set("survey", $("survey").value);
    params.set("period", $("period").value);
    params.set("layers", toggles.map((t) => +yes(t)).join(""));
    if (centred) params.set("focus", "1");
    if (chosen) {
      if (chosen.path)
        params.set(
          "item",
          chosen.polys ? "a-" + chosen.key : (chosen.isLift ? "l" : "r") + chosen.index,
        );
      else if (chosen.place) {
        params.set(
          "label",
          places.findIndex(
            (o) =>
              o[0] === chosen.x && o[1] === chosen.z && o[2] === chosen.name,
          ),
        );
      } else
        params.set(
          "point",
          [chosen.x, chosen.z, chosen.roof]
            .filter((v) => v !== undefined)
            .map((v) => v.toFixed(2))
            .join(","),
        );
    }
    return location.href.split("#")[0] + "#" + params;
  }
  function restore() {
    const p = new URLSearchParams(location.hash.slice(1)),
      cam = (p.get("camera") || "").split(",").map(Number);
    if (
      cam.length !== 5 ||
      !cam.every((v) => Number.isFinite(v) && Math.abs(v) < 100000)
    )
      return;
    flying++;
    footprints.apply(p.get("survey") || "2019", p.get("period"));
    [x, z, dist, yaw, tilt] = cam;
    const bits = p.get("layers");
    if (/^[01]{7,8}$/.test(bits))
      toggles.forEach((id, i) => ($(id).checked = bits[i] === "1"));
    syncTerrain();
    const code = p.get("item") || "";
    if (code.startsWith("a-") || /^[arl][0-9]+$/.test(code)) {
      const a = code.startsWith("a-")
        ? footprints.rows.find((row) => row.key === code.slice(2))
        : { a: footprints.rows, r: runs, l: lifts }[code[0]][+code.slice(1)];
      if (a) {
        show(a);
        centred = p.has("focus");
      }
    } else if (p.has("label")) {
      const l = places[Number(p.get("label"))];
      if (l)
        show({
          place: true,
          name: l[2],
          x: l[0],
          z: l[1],
          w: 0,
          h: 0,
          kind: "Map location",
        });
    } else if (p.has("point")) {
      const a = p.get("point").split(",").map(Number);
      if (
        [2, 3].includes(a.length) &&
        a.every((n) => Number.isFinite(n) && n >= 0 && n <= 20000)
      )
        show({
          x: a[0],
          z: a[1],
          w: 0,
          h: 0,
          house: a.length === 3,
          roof: a[2],
        });
    }
    dirty = true;
    request();
  }
  let toastTimer;
  $("share").onclick = async () => {
    const url = viewLink();
    history.replaceState(null, "", url);
    try {
      await navigator.clipboard.writeText(url);
      $("toast").textContent = "View link copied";
      $("toast").hidden = false;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => ($("toast").hidden = true), 2400);
    } catch {
      $("copyURL").value = url;
      $("copyBox").showModal();
      $("copyURL").select();
    }
  };
  window.addEventListener("hashchange", restore);

  footprints.apply("all", "all");
  resize();
  restore();
  draw();
  $("splash").hidden = true;
}
boot().catch(fail);
