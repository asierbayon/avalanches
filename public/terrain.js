// North-up RG grids. Each cell has one byte each for release and flow.
// Walensee packs both scenarios into a single on-demand download.
export function terrainGrids(buffer, model) {
  const data = new Uint8Array(buffer);
  const size = model === "autoates" ? 2000 : 4000;
  const bytes = size * size * 2;
  if (data.length !== (model === "autoates" ? 2 : 1) * bytes)
    throw Error("Invalid avalanche terrain grid");
  return {
    size,
    typical: data.subarray(0, bytes),
    infrequent: model === "autoates" ? data.subarray(bytes) : null,
  };
}

export function terrainZone({ data, width }, x, z) {
  const cell = (v) => Math.max(0, Math.min(Math.floor(v / (20000 / width)), width - 1));
  const i = 2 * (cell(z) * width + cell(x));
  return data[i]
    ? "Potential avalanche release area"
    : data[i + 1]
      ? "Avalanche flow path or runout"
      : "Unshaded terrain · Safety unknown";
}
