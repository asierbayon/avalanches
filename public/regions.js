// Resorts on the same square share a download, but keep their own home views.
const walensee = {
  data: "walensee",
  origin: [2731000, 1232000],
  canton: "St. Gallen",
  terrain: "autoates",
};

// The first view is also the home button destination. Positions are metres
// east and south from each square's northwest LV95 corner.
export const regions = [
  {
    id: "davos",
    terrain: "full",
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
    terrain: "full",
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
    terrain: "partial",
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
  {
    ...walensee,
    id: "flumserberg",
    name: "Flumserberg",
    portrait: [7760, 15940, 15600, 2.19, 0.94],
    stations: ["Flumserberg Tannenboden", "Prodalp", "Panüöl"],
    landmarks: [
      "Flumserberg Tannenheim", "Unterterzen", "Oberterzen", "Flums",
      "Leist", "Maschgenkamm", "Prodkamm", "Walensee",
    ],
    views: [
      ["Flumserberg · mountain view", 8100, 15850, 9400, 2.68, 0.87],
      ["Tannenboden · BergJet", 8850, 14690, 2250, 2.61, 0.8],
      ["Tannenheim · Prodalp", 10040, 15480, 3900, 2.54, 0.84],
      ["Prodkamm", 8660, 16350, 3700, 2.1, 0.89],
      ["Maschgenkamm · Panüöl", 6990, 17570, 3650, -0.3, 0.86],
      ["Leist · Seeben", 6020, 17010, 3950, 2.52, 0.85],
      ["Unterterzen · SeeJet", 7820, 13490, 5400, -2.44, 0.81],
    ],
  },
  {
    ...walensee,
    id: "wildhaus",
    name: "Wildhaus",
    portrait: [13200, 4770, 10200, 3.04, 0.97],
    stations: ["Wildhaus Oberdorf", "Wildhaus Freienalp", "Gamsalp"],
    landmarks: ["Wildhaus", "Gamserrugg", "Chäserrugg", "Unterwasser", "Alt St. Johann"],
    views: [
      ["Wildhaus · mountain view", 13200, 4850, 8320, 3.02, 0.88],
      ["Wildhaus · village", 13835, 2178, 2140, 2.9, 0.78],
      ["Oberdorf · Freienalp", 13430, 4030, 3100, 2.85, 0.8],
      ["Gamsalp · Gamsalpbahn", 13220, 4680, 4190, 2.8, 0.81],
      ["Gamserrugg · summit", 12900, 6450, 3800, 2.75, 0.84],
      ["Gamplüt", 13860, 1480, 3350, 0.62, 0.85],
    ],
  },
  {
    ...walensee,
    id: "chaeserrugg",
    name: "Chäserrugg",
    aliases: ["chäserrugg", "chaserrugg"],
    portrait: [10750, 5360, 11600, -3.05, 0.96],
    stations: ["Iltios", "Alp Sellamatt", "Stöfeli (Mittelstation)"],
    landmarks: ["Chäserrugg", "Hinderrugg", "Unterwasser", "Alt St. Johann", "Gamserrugg", "Wildhaus"],
    views: [
      ["Chäserrugg · mountain view", 10700, 5450, 8480, -3.02, 0.88],
      ["Unterwasser · funicular", 10760, 3570, 3000, -2.93, 0.84],
      ["Iltios · cable car", 11010, 4920, 4420, -3.08, 0.83],
      ["Stöfeli · Espel", 11360, 5080, 3100, 2.84, 0.87],
      ["Chäserrugg · summit", 11080, 7420, 3090, 2.61, 0.88],
      ["Alt St. Johann · Alp Sellamatt", 9510, 4080, 3620, -2.74, 0.82],
    ],
  },
];

export function regionFor(url) {
  const id = url.searchParams.get("region")?.toLowerCase();
  return regions.find((r) => r.id === id || r.aliases?.includes(id)) ?? regions[0];
}

export function regionLink(url, region) {
  const next = new URL(url);
  next.hash = "";
  if (region === regions[0]) next.searchParams.delete("region");
  else next.searchParams.set("region", region.id);
  return next.href;
}

export function dataPath(region) {
  return region === regions[0] ? "data/" : `data/${region.data ?? region.id}/`;
}
