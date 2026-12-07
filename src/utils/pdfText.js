// jsPDF's built-in fonts are WinAnsi only; swap typographic quotes/dashes for safe equivalents.
export const clean = (s) =>
  String(s ?? '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-');
