const glyphs = {
  layers: "m2 7 10-5 10 5-10 5z M2 12l10 5 10-5M2 17l10 5 10-5",
  search: "M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0M15.5 15.5 21 21",
  chevron: "M6 9l6 6 6-6",
  close: "m6 6 12 12M6 18 18 6",
  plus: "M5 12h14M12 5v14",
  minus: "M5 12h14",
  home: "M3 11 12 3l9 8v9H15v-6H9v6H3z",
  ski: "m2 19 8-15 5 9 3-5 5 11zM7 10l3 2 2-3",
  lift: "M1 7 23 2M12 5v4M7 9h10a3 3 0 0 1 3 3v5a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3v-5a3 3 0 0 1 3-3M4 16h16M12 9v7",
  avalanche: "M2 19 10 4l4 7 3-4 5 12zM8 10l4 2-3 3 5 4",
  terrain: "M2 19 8 8l3 4 4-9 7 16zM6 12l3 2 2-2 4 3 4-3",
  house: "M3 20V9l7-5 7 5v11zM17 11h4v9h-4M8 20v-6h4v6",
  tree: "M12 2 6 10h3l-5 7h16l-5-7h3zM12 17v5",
  water: "M2 6q3-3 6 0t6 0 7 0M2 12q3-3 6 0t6 0 7 0M2 18q3-3 6 0t6 0 7 0",
  label: "M5 7V4h14v3M12 4v16M8 20h8",
  extent: "M4 9V4h5m6 0h5v5m0 6v5h-5M9 20H4v-5",
  link: "M10 14a4.5 4.5 0 0 0 6.3 0l4-4a4.5 4.5 0 0 0-6.3-6.4l-2.3 2.3M14 10a4.5 4.5 0 0 0-6.3 0l-4 4A4.5 4.5 0 0 0 10 20.4l2.3-2.3",
  help: "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M12 16v-5m0-3v-.1",
  focus: "M3 12h4m10 0h4m-9-9v4m0 10v4M19 12a7 7 0 1 1-14 0 7 7 0 0 1 14 0",
  pan: "M12 2v20M2 12h20M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3M19 9l3 3-3 3",
  orbit: "M8 12a4 4 0 1 1 8 0 4 4 0 1 1-8 0M5 9C-2 18 10 22 19 15S18 1 7 8m1-4L7 8l4 1",
};
export function icons(root = document) {
  for (const node of root.querySelectorAll("[data-i]")) {
    node.innerHTML =
      '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" aria-hidden="true" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="' +
      glyphs[node.dataset.i] +
      '"/></svg>';
  }
}
