// The first view is also the home button destination. Positions are metres
// east and south from each square's northwest LV95 corner.
export const regions = [
  {
    id: "davos",
    name: "Davos Klosters",
    origin: [2772000, 1197000],
    landmarks: [
      "Davos Platz", "Davos Dorf", "Klosters", "Weissfluhjoch", "Jakobshorn",
      "Gotschnagrat", "Davoser See", "Rinerhorn", "Parsennhütte", "Pischa",
    ],
    views: [
      ["Davos · mountain view", 10700, 10300, 13250, 0.65, 0.73],
      ["Davos Dorf · streets", 11236, 10039, 940, 0.63, 0.66],
      ["Davos Platz · town centre", 10075, 11620, 1340, 2.5, 0.75],
      ["Parsenn · Weissfluhjoch", 9330, 6890, 5600, 0.55, 0.81],
      ["Jakobshorn", 11500, 13450, 5700, -2.5, 0.84],
      ["Klosters · Gotschna", 13100, 3500, 5700, 1.28, 0.85],
      ["Rinerhorn", 8510, 17450, 5500, -2.7, 0.88],
      ["Pischa", 16200, 10100, 5100, -0.87, 0.81],
      ["Dischma · avalanche valley", 15330, 15800, 8900, 1.07, 0.78],
    ],
  },
  {
    id: "arosa",
    name: "Arosa Lenzerheide",
    portrait: [10300, 8940, 24800, -1.04, 0.89],
    origin: [2755000, 1190000],
    landmarks: [
      "Arosa", "Lenzerheide/Lai", "Parpaner Rothorn", "Weisshorn", "Hörnli",
      "Piz Scalottas", "Piz Raschil / Stätzerhorn", "Churwalden", "Valbella",
    ],
    views: [
      ["Arosa Lenzerheide · mountain view", 9550, 9220, 21100, 0.44, 0.85],
      ["Arosa · Obersee", 15940, 6360, 2020, 1.14, 0.78],
      ["Lenzerheide · village", 6976, 12659, 2200, 0.12, 0.83],
      ["Weisshorn · Arosa", 14200, 6160, 6100, 1.15, 0.8],
      ["Hörnli · Urdenbahn", 10800, 8170, 5300, 0.21, 0.89],
      ["Parpaner Rothorn", 8560, 10850, 7100, -1.44, 0.8],
      ["Piz Scalottas", 4640, 13150, 5500, 1.6, 0.85],
      ["Churwalden · Heidbüel", 4960, 7850, 5500, 2.28, 0.85],
    ],
  },
  {
    id: "laax",
    partialTerrain: true,
    name: "Laax Flims Falera",
    portrait: [9000, 11830, 28700, 0.68, 0.97],
    origin: [2728000, 1201000],
    stations: ["Crap Sogn Gion"],
    landmarks: [
      "Laax GR", "Flims Dorf", "Falera", "Crap Masegn",
      "Bündner Vorab", "La Siala", "Flims Waldhaus", "Lag la Cauma",
    ],
    views: [
      ["Laax Flims Falera · mountain view", 7700, 11280, 20200, -0.38, 0.88],
      ["Laax · village", 10757, 15618, 2000, 0.18, 0.8],
      ["Laax · Murschetg", 11210, 13950, 1950, 0.93, 0.83],
      ["Flims Dorf · Arena Express", 12600, 12290, 2450, 0.6, 0.81],
      ["Falera · Curnius", 8840, 15120, 4600, 0.38, 0.84],
      ["Crap Sogn Gion", 7550, 12330, 5700, 0.73, 0.84],
      ["Crap Masegn · Fuorcla", 5020, 11080, 5200, 0.46, 0.85],
      ["Vorab · glacier", 3990, 8100, 5900, 0.36, 0.8],
      ["La Siala · Nagens", 7720, 8410, 5700, 0.51, 0.87],
    ],
  },
];

export function regionFor(url) {
  const id = url.searchParams.get("region");
  return regions.find((region) => region.id === id) ?? regions[0];
}

export function regionLink(url, region) {
  const next = new URL(url);
  next.hash = "";
  if (region === regions[0]) next.searchParams.delete("region");
  else next.searchParams.set("region", region.id);
  return next.href;
}

export function dataPath(region) {
  return region === regions[0] ? "data/" : `data/${region.id}/`;
}
