// At the bottom of Chrüzpiste, just short of the Tannenboden lifts.
export function makeWipeout(T, height) {
  const x = 8696, z = 14768;
  const skier = new T.Group();
  skier.position.set(x, height(x, z), z);
  skier.rotation.y = 2.61;
  skier.scale.setScalar(4.5); // Exaggerate like a map symbol at close zoom.

  const puffs = [], blocks = [];
  const snow = 0xffffff, ink = 0x142341, red = 0xff3920, gold = 0xffcf27;
  const blue = 0x1655cb, mint = 0x2bffce;
  const part = new T.Object3D();
  function add(batch, color, x, y, z, w, h, d, angle = 0, roll = 0) {
    part.position.set(x, y, z);
    part.rotation.set(roll, 0, angle, "ZXY");
    part.scale.set(w, h, d);
    part.updateMatrix();
    batch.push([part.matrix.clone(), new T.Color(color)]);
  }

  // The helmet has disappeared into the powder. One hand signals all good.
  add(puffs, red, 0, .39, 0, .29, .43, .23, -.13);
  add(puffs, gold, -.01, .44, 0, .3, .09, .24, -.13);
  add(puffs, ink, .03, .67, 0, .27, .1, .21, -.13);
  add(puffs, red, .44, .29, .07, .34, .12, .13, .19);
  add(puffs, red, .73, .44, .14, .12, .24, .13, -.27);
  add(puffs, ink, .77, .59, .18, .125, .065, .14);
  add(puffs, gold, .80, .72, .19, .15, .13, .12);
  add(puffs, gold, .72, .85, .19, .06, .15, .07, .21);
  add(puffs, red, -.38, .25, 0, .32, .12, .13, -.2);
  add(puffs, gold, -.71, .17, 0, .15, .13, .12);

  for (const side of [-1, 1]) {
    const depth = side * .17;
    const ankle = side * .43, level = side < 0 ? 1.51 : 1.35;
    add(puffs, blue, side * .26, .89, depth / 2, .155, .36, .16, -side * .53);
    add(puffs, blue, ankle, (level + .86) / 2, depth, .14, .25, .145);
    add(blocks, ink, ankle, level - .18, depth, .25, .27, .27);
    add(blocks, mint, ankle, level - .23, depth, .26, .05, .28);
    add(blocks, ink, ankle, level - .085, depth, .39, .16, .26, -side * .5);

    // Cross the skis at different depths, with contrasting bases and bent tips.
    const angle = -side * .5, base = side < 0 ? mint : gold;
    function ski(color, along, up, length, thick, bend = 0) {
      add(blocks, color, ankle + along * Math.cos(angle) - up * Math.sin(angle),
        level + along * Math.sin(angle) + up * Math.cos(angle), depth,
        length, thick, .19, angle + bend, .22);
    }
    ski(ink, -side * .14, 0, 1.88, .09);
    ski(base, -side * .14, .014, 1.83, .068);
    ski(red, -side * .87, .015, .12, .075);
    ski(ink, -side * 1.16, -.038, .21, .095, side * .42);

    // Powder kicked up in the landing.
    add(puffs, snow, side * .24, -.03, .13, .38, .24, .39);
    add(puffs, snow, side * .57, -.05, .22, .25, .18, .26);
    add(puffs, snow, side * .94, .28, .21, .061, .061, .061);
    add(puffs, snow, side * 1.04, .42, .18, .036, .036, .036);
  }
  add(puffs, snow, 0, .03, .27, .29, .24, .29);

  // Two draw calls, with shading independent of the map's terrain shader.
  const material = new T.MeshMatcapMaterial();
  function batch(geometry, parts) {
    const mesh = new T.InstancedMesh(geometry, material, parts.length);
    parts.forEach(([matrix, color], i) => {
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, color);
    });
    skier.add(mesh);
  }
  batch(new T.SphereGeometry(1, 12, 8), puffs);
  batch(new T.BoxGeometry(), blocks);
  return skier;
}
