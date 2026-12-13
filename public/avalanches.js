// Keep the SPOT arrays in their original order for links such as survey=2018&item=a12.
export const sources = new Map([
  ["all", "All sources"],
  ["register", "StorMe"],
  ["2019", "SPOT6 · 2019"],
  ["2018", "SPOT6 · 2018"],
  ["aerial", "Aerial · 1999"],
  ["wet", "Wet snow"],
  ["reference", "Photo study"],
]);

const dates = { 2019: "2019-01-16", 2018: "2018-01-24" };
const months = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");

function dateLabel(date) {
  if (!date) return "Undated";
  const [year, month, day] = date.split("-");
  if (!month) return year;
  return [day && Number(day), months[month - 1], year]
    .filter(Boolean)
    .join(" ");
}

export function catalogue([recent, old], aerial, wet, reference, register) {
  const records = { 2019: recent, 2018: old, aerial, wet, reference, register };
  const all = [];
  for (const [source, rows] of Object.entries(records)) {
    rows.forEach((a, i) => {
      a.source = source;
      a.key = source + "-" + a.id;
      a.date ??= dates[source];
      a.period = a.date.split("-")[0] || "undated";
      a.when = dateLabel(a.date);
      a.number = i + 1;
      a.hectares = a.area < 50 ? "<0.01 ha" : (a.area / 10000).toFixed(2) + " ha";
      all.push(a);
    });
  }
  // Sort a separate array. The original survey ordering is part of the URL format.
  records.all = all.sort((a, b) => b.date.localeCompare(a.date));
  return records;
}

export function filterFootprints(records, source, period) {
  if (!sources.has(source) || !records[source].length) source = "all";
  const rows = records[source];
  const periods = [...new Set(rows.map((a) => a.period))];
  if (periods.length > 1) periods.unshift("all");
  if (!periods.includes(period)) period = periods[0];
  return {
    source,
    periods,
    period,
    rows: period === "all" ? rows : rows.filter((a) => a.period === period),
  };
}

const types = {
  SLAB: "Slab avalanche",
  LOOSE_SNOW: "Loose snow avalanche",
  FULL_DEPTH: "Full-depth avalanche",
  Gleitschneelawine: "Glide avalanche",
  Staublawine: "Powder avalanche",
  Fliesslawine: "Flowing avalanche",
};
const evidence = {
  vermutet: "Presumed extent",
  erwiesen: "Confirmed extent",
  "aus externer Datenquelle (unbestimmt)": "Extent certainty unspecified",
};

export function sourceName(a) {
  if (dates[a.source]) return "SPOT6";
  if (a.source === "aerial") return "Aerial survey";
  return sources.get(a.source);
}

export function coverageNote({ source, period, rows }) {
  if (source === "all" && period === "all")
    return "Coverage varies by year. Several footprints can show the same avalanche.";
  if (period === "undated")
    return "StorMe lists no reliable date for these footprints.";

  const counts = new Map();
  for (const a of rows) {
    const name = sourceName(a);
    counts.set(name, (counts.get(name) || 0) + 1);
  }
  if (counts.size > 1) {
    const parts = [...counts].map(([name, count]) => name + " (" + count + ")");
    return parts.join(" · ") + ". Coverage is incomplete. Sources can overlap.";
  }

  const first = rows[0];
  if (first.source === "register")
    return "StorMe only. The register misses many avalanches away from settlements and infrastructure.";
  if (first.source === "wet")
    return "Only selected wet-snow avalanches are included.";
  if (first.source === "reference")
    return "Only the photo study’s reference outlines are included.";
  const dates = [...new Set(rows.map((a) => a.when))].reverse();
  return "Only footprints visible in imagery from " + dates.join(" and ") + " are included.";
}

export function footprintDetails(a, fmt) {
  const image = dates[a.source] || a.source === "aerial";
  const kind = [sourceName(a), a.when, "#" + a.number].join(" · ");
  const titleText =
    a.source === "wet" ? "Wet-snow avalanche" : types[a.typ] || "Avalanche";
  const stats = [a.hectares];
  if (a.aspect) stats.unshift(a.aspect + " aspect");
  const lines = [];
  if (a.place) lines.push(a.place);
  if (a.alt && a.end) {
    stats.push(fmt(a.alt - a.end) + " m drop");
    lines.push("Release " + fmt(a.alt) + " m · Deposit " + fmt(a.end) + " m");
  } else if (a.size) stats.push("Size " + a.size);
  if (image) lines.push("Date of imagery");
  if (a.record) lines.push(a.record + " · " + evidence[a.evidence]);
  if (a.source === "reference")
    lines.push("Winter reference outline " + a.id.toUpperCase());
  if (a.cut) lines.push("Footprint extends beyond this map.");
  return { kind, titleText, desc: [stats.join(" · "), ...lines].join("\n") };
}

export function historyControls(records, clear, select) {
  const source = document.getElementById("survey");
  const period = document.getElementById("period");
  const event = document.getElementById("event");
  const older = document.getElementById("older");
  const newer = document.getElementById("newer");
  let current;
  for (const [value, name] of sources)
    if (records[value].length) source.add(new Option(name, value));

  function apply(name, year) {
    current = filterFootprints(records, name, year);
    clear();
    document.getElementById("ava").checked = true;
    source.value = current.source;
    const labels = { all: "All years", undated: "Undated" };
    period.replaceChildren(
      ...current.periods.map((y) => new Option(labels[y] || y, y)),
    );
    period.value = current.period;
    period.disabled = current.periods.length === 1;
    document.getElementById("historyNote").textContent = coverageNote(current);
    // Dates run newest first. Undated records are only selectable by menu.
    const years = current.periods.filter((y) => y !== "all" && y !== "undated");
    const index = years.indexOf(current.period);
    older.disabled = years.length < 2 || index === years.length - 1;
    newer.disabled = years.length < 2 || index === 0;
    older.onclick = () =>
      apply(name, index < 0 ? years.at(-1) : years[index + 1]);
    newer.onclick = () => apply(name, index < 0 ? years[0] : years[index - 1]);

    const count = current.rows.length;
    const summary =
      count.toLocaleString("en-US") +
      (count === 1 ? " mapped footprint" : " mapped footprints");
    event.replaceChildren(
      new Option(summary, ""),
      ...current.rows.map((a) => {
        const parts = [
          a.when,
          sourceName(a),
          "#" + a.number,
          a.hectares,
          a.place || a.aspect,
        ];
        return new Option(parts.filter(Boolean).join(" · "), a.key);
      }),
    );
  }

  source.onchange = () => apply(source.value, "all");
  period.onchange = () => apply(source.value, period.value);
  event.onchange = () => {
    const a = current.rows.find((row) => row.key === event.value);
    if (a) select(a, true);
    else clear();
  };
  return {
    apply,
    get rows() {
      return current.rows;
    },
  };
}
