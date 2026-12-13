// Bake four conifer silhouettes at two elevations. Instanced trees share a
// single small mipmapped texture, even in regions with a million canopy peaks.
function crowns(T) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const pen = canvas.getContext("2d");
  const shades = Array.from({ length: 8 }, (_, i) => {
    const light = i * 8;
    return [
      `rgb(${10 + light},${37 + light},${41 + light})`,
      `rgb(${168 + light},${190 + light},${203 + light})`,
    ];
  });
  for (const overhead of [false, true]) {
    for (let i = 0; i < 4; i++) {
      pen.setTransform(1, 0, 0, overhead ? 2 : 1, 64 + i * 128, overhead ? 384 : 6);
      drawCrown(pen, shades, overhead, 412 + i);
    }
  }
  const texture = new T.CanvasTexture(canvas);
  texture.flipY = false;
  // Keep transparent texels from darkening thin branches in the mipmaps.
  texture.premultiplyAlpha = true;
  return texture;
}

// Reusing the seed gives the same branches in the side and overhead views.
function drawCrown(pen, shades, overhead, seed) {
  const rand = () => ((seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296);
  pen.fillStyle = "#383832";
  if (!overhead) pen.fillRect(-2, 5, 4, 244);
  // Draw from the lowest whorl up. Each bough has a drooping dark
  // underside, with smaller cushions of snow resting on its upper face.
  for (let tier = 12; tier >= 0; tier--) {
    const angle = rand() * Math.PI * 2;
    const boughs = [];
    for (let j = 0; j < 8; j++) {
      const a = angle + j * Math.PI / 4 + rand() * 0.3;
      const r = (5 + tier * 4) * (0.72 + 0.32 * rand());
      boughs.push([r * Math.sin(a), r * Math.cos(a)]);
    }
    for (const [dx, dz] of boughs.sort((a, b) => a[1] - b[1])) {
      const y = overhead ? 0 : 4 + tier * 14.75;
      const drop = 11 + tier * 0.85 + dz * 0.4 + rand() * 5;
      const dy = overhead ? dz : drop;
      const width = 2.35 + 0.3 * tier + rand() * 1.9;
      const shade = shades[Math.floor(rand() * 5 + (12 - tier) * 0.24)];
      const depth = 0.27 + rand() * 0.49;
      const length = Math.hypot(dx, dy);
      const nx = -dy / length, ny = dx / length;
      // A jagged edge of needles under a narrower ribbon of snow.
      for (let snow = 0; snow <= 1; snow++) {
        pen.fillStyle = shade[snow];
        pen.beginPath();
        for (let k = 0; k <= 16; k++) {
          const t = Math.min(k, 16 - k) / 8;
          const w = width * (1.21 - t * 0.85) * (k < 8 ? 1 : -1);
          const fringe = w * (0.53 + rand()) * (snow ? depth : 1);
          const edge = width * (snow ? -0.55 : rand() * 1.95);
          pen.lineTo(
            dx * t + nx * fringe,
            y + dy * t + ny * fringe + (overhead ? 0 : edge),
          );
        }
        pen.fill();
      }
    }
  }
}

export function winterForestMaterial(T) {
  return new T.ShaderMaterial({
    uniforms: { crowns: { value: crowns(T) } },
    alphaToCoverage: true,
    vertexShader: `
attribute vec4 trunk;
varying vec2 coord;
varying vec3 lighting;
void main() {
  vec4 p = modelViewMatrix * vec4(trunk.xyz, 1.);
  float seed = fract(trunk.x * .3125 + trunk.z * .0793);
  float radius = trunk.w * (.18 + .074 * seed);
  // Project the tree's height onto the view plane. As it foreshortens,
  // the top view takes over and stays centered on the canopy peak.
  float pitch = modelViewMatrix[1].z;
  float top = smoothstep(.78, .99, pitch);
  p.x += position.x * radius;
  p.y += mix(position.y * trunk.w * modelViewMatrix[1].y, (2. * position.y - 1.) * radius, top);
  p.z += pitch * trunk.w * mix(position.y, .55, top);
  coord = vec2((floor(seed * 4.) + .5 + .5 * position.x) * .25, .5 * (1. - position.y));
  float sun = -.43 * (modelViewMatrix[0].x + modelViewMatrix[2].x);
  lighting = vec3(.83 + .17 * fract(seed * 31.) + .19 * position.y, sun * position.x, top);
  gl_Position = projectionMatrix * p;
}`,
    fragmentShader: `
uniform sampler2D crowns;
varying vec2 coord;
varying vec3 lighting;
void main() {
  vec4 side = texture2D(crowns, coord);
  vec4 top = texture2D(crowns, coord + vec2(0., .5));
  vec4 c = mix(side, top, lighting.z);
  if (c.a < .25) discard;
  vec3 color = c.rgb / c.a * (lighting.x + lighting.y * .33);
  gl_FragColor = vec4(color, smoothstep(.25, .69, c.a));
}`,
  });
}

// Anchor near trees to the snow. Batch soft blue silhouettes into the
// existing detail canvas, below the roads and the ski and survey layers.
export function treeShadows(ctx, forest, left, top, span) {
  const path = new Path2D();
  for (const tile of forest.children) {
    const { x, z } = tile.userData;
    if (x < left - 320 || x > left + span + 250 ||
        z < top - 320 || z > top + span + 250) continue;
    const points = tile.geometry.attributes.trunk.array;
    for (let i = 0; i < points.length; i += 4) {
      const u = points[i], v = points[i + 2], height = points[i + 3];
      if (u < left - height || u > left + span ||
          v < top - height || v > top + span) continue;
      const r = height * .14;
      path.moveTo(u, v);
      path.lineTo(u + r * 2, v);
      path.lineTo(u + height, v + height);
      path.lineTo(u, v + r * 2);
      path.closePath();
    }
  }
  ctx.fillStyle = "#28497944";
  ctx.fill(path);
}
