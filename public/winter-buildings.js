// Keep the surveyed roof and wall triangles intact for picking. The windows
// are a cartographic texture, anchored to each building's upper wall edge.
export function addWinterBuildings(T, group, buildings) {
  const material = new T.ShaderMaterial({
    side: T.DoubleSide,
    extensions: { derivatives: true },
    vertexShader: `
      attribute float surface;
      varying float tag;
      varying vec3 loc;
      void main() {
        tag = surface;
        loc = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying float tag;
      varying vec3 loc;

      void main() {
        vec3 dx = dFdx(loc), dy = dFdy(loc);
        vec3 normal = normalize(cross(dx, dy));
        float light = dot(normal, normalize(vec3(-.43, .79, -.43)));
        float distanceToEye = 1. / gl_FragCoord.w;
        vec3 color;
        if (tag > 254.5) {
          // Leave fascia and steep faces dark. Blue-slate roofs keep towns
          // legible as individual houses shrink to a few pixels.
          float snow = smoothstep(.40, .80, normal.y);
          vec3 slate = vec3(.30, .37, .46) + light * .18;
          vec3 frost = mix(vec3(.56, .69, .82), vec3(.97, .98, 1.),
                           smoothstep(-.08, .97, light));
          snow *= 1. - .70 * smoothstep(300., 3800., distanceToEye);
          color = mix(slate, frost, snow);
        } else {
          float style = fract(floor(tag + .5) * .618034);
          vec3 plaster = mix(vec3(.77, .69, .60), vec3(.98, .94, .84), style);
          vec3 wood = vec3(.54, .38, .28) + style * .11;
          float stucco = smoothstep(.24, .42, style);
          color = mix(wood, plaster, stucco);
          color *= vec3(.81, .84, .89) + vec3(.43, .39, .32) * light;

          // Suppress unresolved rows of windows on distant or grazing walls.
          float pixel = max(length(dx), length(dy));
          if (pixel < 1.25) {
            float u = abs(normal.x) > abs(normal.z) ? loc.z : loc.x;
            if (min(abs(normal.x), abs(normal.z)) > .38)
              u = (loc.x - sign(normal.x * normal.z) * loc.z) * .707107;
            vec2 cell = vec2(u / (2.9 + style * .6), (tag * .2 - loc.y) / 3.1875);
            vec2 local = fract(cell) - .5;
            vec2 d = abs(local);
            float edge = max(d.x - .175 - .044 * style, d.y - .225);
            float aa = max(.015, pixel * .16);
            float detail = 1. - smoothstep(.4, 1.25, pixel);
            // Timber bands, recessed frames and a few warm panes.
            color *= 1. - detail * (.22 - .14 * stucco) * smoothstep(.39, .47, d.y);
            float frame = 1. - smoothstep(.04 - aa, .04 + aa, edge);
            float pane = 1. - smoothstep(-aa, aa, edge);
            float seed = fract(52.982 * fract(dot(floor(cell), vec2(.06711, .00584)) + style));
            vec3 glass = vec3(.28, .38, .48) - .53 * local.y;
            glass = mix(glass, vec3(.98, .76, .48), smoothstep(.83, .92, seed));
            color = mix(color, vec3(.23, .19, .17), detail * frame);
            color = mix(color, glass, detail * pane);
          }
        }
        gl_FragColor = vec4(color, 1.);
      }`,
  });

  const data = new Uint16Array(buildings);
  for (let i = 0; i < data.length; ) {
    const tile = data[i];
    let end = i, n = 0;
    while (end < data.length && data[end] === tile) {
      n += data[end + 2];
      end += 3 + data[end + 2] * 3;
    }
    const verts = new Float32Array(n * 3);
    const surface = new Uint8Array(n);
    for (let vertex = 0; i < end; ) {
      const roof = data[i + 1], count = data[i + 2], start = vertex;
      let top = 0;
      i += 3;
      for (let t = 0; t < count; t++, i += 3, vertex++) {
        verts[vertex * 3] = data[i] / 3;
        verts[vertex * 3 + 1] = data[i + 2] / 10;
        verts[vertex * 3 + 2] = data[i + 1] / 3;
        top = Math.max(top, data[i + 2]);
      }
      // One byte per vertex. Reserve 255 for roofs. For walls the vertical
      // pattern repeats every 51 m (16 floors), sampled in 20 cm steps.
      surface.fill(roof ? 255 : Math.round(top / 2) % 255, start, vertex);
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute("position", new T.BufferAttribute(verts, 3));
    geometry.setAttribute("surface", new T.BufferAttribute(surface, 1));
    const mesh = new T.Mesh(geometry, material);
    mesh.userData.tile = tile;
    group.add(mesh);
  }
}
