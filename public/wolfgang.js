// A little kiosk on the forecourt southeast of Davos Wolfgang station.
// Keep the scenery in its own group, outside the surveyed building meshes.
export function churrosStand(T, height) {
  const stand = new T.Group();
  const x = 12331, z = 7433;
  stand.position.set(x, height(x, z), z);
  stand.rotation.y = 0.18;

  const cube = new T.BoxGeometry();
  const trim = 0x371c19, cream = 0xffedbf;
  const parts = [];
  function box(color, w, h, d, y, z, x = 0, pitch = 0, roll = 0) {
    const part = new T.Object3D();
    part.scale.set(w, h, d);
    part.position.set(x, y, z);
    part.rotation.set(pitch, 0, roll);
    part.updateMatrix();
    parts.push([part.matrix, new T.Color(color)]);
  }

  // Timber counter, lit serving hatch and a pair of paper cones.
  box(0x643321, 6.2, 4, 3.6, 1.2, 0);
  box(trim, 5.7, 2.1, 0.1, 2.1, 1.83);
  box(0xffad46, 5.3, 1.75, 0.1, 2.1, 1.9);
  box(trim, 6.5, 0.22, 0.85, 1.18, 2.08);
  for (const side of [-1, 1]) {
    const cx = side * 1.9;
    for (const i of [-1, 0, 1])
      box(0x9e470e, 0.15, 0.88, 0.16, 1.94, 2.13, cx + i * 0.23, 0, -i * 0.28);
    box(cream, 0.67, 0.55, 0.45, 1.56, 2.15, cx);
  }

  // Snow cap and striped canvas projecting over the counter.
  box(trim, 6.9, 0.32, 4.2, 3.28, 0);
  box(0xeff7ff, 7, 0.21, 4.25, 3.54, 0);
  for (let i = -4; i <= 4; i++)
    box(i % 2 ? cream : 0xc52126, 0.78, 0.24, 1.85, 3.17, 2.34, i * 0.78, 0.38);

  // Batch all the solid pieces in one draw.
  const body = new T.InstancedMesh(cube, new T.MeshBasicMaterial(), parts.length);
  parts.forEach(([matrix, color], i) => {
    body.setMatrixAt(i, matrix);
    body.setColorAt(i, color);
  });
  stand.add(body);

  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#a6111b";
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = "#fff4ca";
  ctx.font = "900 104px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("CHURROS", 256, 102, 482);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  const lettering = new T.MeshBasicMaterial({ map });
  const edge = new T.MeshBasicMaterial({ color: trim });
  const sign = new T.Mesh(cube, [edge, edge, edge, edge, lettering, lettering]);
  sign.scale.set(6.8, 1.7, 0.36);
  sign.position.set(0, 4.42, 0.72);
  sign.rotation.x = -0.23;
  stand.add(sign);
  return stand;
}
