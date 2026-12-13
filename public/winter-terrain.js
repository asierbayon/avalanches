// A single pass down the NW–SE diagonals gives every tile the same light
// and snow line, even when its mesh changes resolution. Elevations in the
// source grid are fifths of a metre. Each texel spans two 8 m intervals.
export function winterRelief(heights, width = 2501) {
  const size = (width - 1) / 2;
  const data = new Uint8Array(size * size * 2);
  const horizon = new Float32Array(size * 2 - 1);
  const drop = 16 * Math.SQRT2 * 5 * Math.tan(27 * Math.PI / 180);
  for (let y = 0, k = 0; y < size; y++) {
    for (let x = 0, i = (y * 2 + 1) * width + 1; x < size; x++, i += 2) {
      const dx = heights[i + 1] - heights[i - 1];
      const dz = heights[i + width] - heights[i - width];
      // 1 - cosine of the slope, independent of aspect and illumination.
      data[k++] = Math.round(255 * (1 - 80 / Math.sqrt(6400 + dx * dx + dz * dz)));
      const diagonal = size - 1 + x - y;
      const top = Math.max(heights[i], horizon[diagonal] - drop);
      horizon[diagonal] = top;
      // Soften the edge of the projected shadow over 24 vertical metres.
      data[k++] = Math.min(255, Math.round((top - heights[i]) * 255 / 120));
    }
  }
  return data;
}

export function winterTextures(T, heights, webgl2) {
  const relief = new T.DataTexture(winterRelief(heights), 1250, 1250,
    webgl2 ? T.RGFormat : T.LuminanceAlphaFormat);
  relief.magFilter = T.LinearFilter;
  relief.minFilter = webgl2 ? T.LinearMipmapLinearFilter : T.LinearFilter;
  relief.generateMipmaps = webgl2;
  relief.needsUpdate = true;

  // Fixed seed and mipmaps keep the grain attached to the mountain at
  // every scale, without an animation loop or a downloaded texture.
  const grain = new Uint8Array(256 * 256);
  let seed = 137;
  for (let i = 0; i < grain.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    grain[i] = seed >>> 24;
  }
  const noise = new T.DataTexture(grain, 256, 256, webgl2 ? T.RedFormat : T.LuminanceFormat);
  noise.wrapS = noise.wrapT = T.RepeatWrapping;
  noise.magFilter = T.LinearFilter;
  noise.minFilter = T.LinearMipmapLinearFilter;
  noise.generateMipmaps = true;
  noise.needsUpdate = true;
  return { winterMap: { value: relief }, grainMap: { value: noise } };
}

// The hillshade and the atlas overlays are both in display colour space.
export const winterShader = (webgl2) => `
uniform sampler2D winterMap, grainMap;
vec3 winterSurface(vec2 uv, float altitude, float b, vec3 coverMask) {
  vec2 face = texture2D(winterMap, uv).${webgl2 ? "rg" : "ra"};
  vec2 metres = uv * 20000.;
  // Broad drifts, broken rock edges and fine, wind-stretched snow.
  float drift = texture2D(grainMap, metres / 7400.).r - .5;
  float grit = texture2D(grainMap, metres / 1370.).r - .5;
  vec2 wind = mat2(.8, .6, -.6, .8) * metres;
  float powder = texture2D(grainMap, wind / vec2(410., 94.)).r - .5;
  float shade = smoothstep(.02, 1., face.y);
  float exposure = face.x + drift * .12 + grit * .14 + powder * .065;
  float cliff = smoothstep(.20, .38, exposure);
  float alpine = smoothstep(420., 1220., altitude + 210. * drift + 65. * grit);

  vec3 snow = mix(vec3(.37,.52,.70), vec3(.81,.88,.945), smoothstep(.24,.81,b));
  snow += vec3(.19,.112,.025) * clamp((b - .695) / .30, 0., 1.);
  // Preserve relief in bright snow and add wind-scoured texture up close.
  snow += .028 * drift + .036 * grit + .074 * powder;
  snow += .16 * (b - texture2D(relief, uv, 2.).r);
  vec3 stone = mix(vec3(.19,.25,.33), vec3(.71,.68,.63), b);
  stone += grit * .16 + powder * .11;
  vec3 meadow = mix(vec3(.34,.42,.49), vec3(.81,.82,.76), b);
  vec3 land = mix(mix(meadow, snow, .28 + .72 * alpine), stone, cliff * .92);
  land *= mix(vec3(1.), vec3(.70,.81,.94), shade);

  float trees = wood * smoothstep(.035,.96,coverMask.r);
  vec3 canopy = mix(vec3(.075,.19,.24), vec3(.34,.49,.49), b);
  canopy += (.13 * alpine + .13 * grit) * coverMask.r;
  land = mix(land, canopy * (1. - .25 * shade), trees * .94);
  land *= 1. - .23 * coverMask.g * wood - .36 * coverMask.b * bld;
  return land;
}`;

// The map ends at the survey boundary. A pale blue horizon keeps its
// silhouette distinct without inventing mountains beyond the data.
export function winterSky(T) {
  const canvas = document.createElement("canvas");
  canvas.width = 2;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  const sky = ctx.createLinearGradient(0, 0, 0, 512);
  sky.addColorStop(0, "#95bfdf");
  sky.addColorStop(.32, "#d6e7f1");
  sky.addColorStop(.62, "#eef3f5");
  sky.addColorStop(1, "#d2e1eb");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 2, 512);
  const background = new T.CanvasTexture(canvas);
  background.colorSpace = T.SRGBColorSpace;
  return background;
}

// A repeatable surface for the mapped lake polygons. Canvas patterns
// follow the map transform so ripples stay still while the camera moves.
export function lakePattern(ctx) {
  const tile = document.createElement("canvas");
  tile.width = tile.height = 256;
  const water = tile.getContext("2d");
  water.fillStyle = "#3c96ad";
  water.fillRect(0, 0, 256, 256);
  let seed = 39;
  const next = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 2400; i++) {
    const x = next() * 256, y = next() * 256;
    const length = 3 + next() ** 2 * 23;
    water.fillStyle = i % 2 ? "#bce8ef24" : "#19537728";
    water.fillRect(x, y, length, 1);
    if (x + length > 256) water.fillRect(x - 256, y, length, 1);
  }
  return ctx.createPattern(tile, "repeat");
}
