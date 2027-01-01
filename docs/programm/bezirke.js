// Bezirke und ihre Namen; jedes Team heißt wie sein Bezirk.
// KARTEN: Bezirke, deren Handy-Karte fertig ist (daten/bezirk-<Kennung>.json). Danach richten sich auch skripte/fassung.js und die Ablage ohne Netz (sw.js).
(function (g) {
  'use strict';
  const TEAMS = [...['1 Nord', '1 Süd', '2 Ost', '2 West', '3', '4 Ost', '4 West', '5 Ost', '5 West', '6 Ost', '6 West', '7 Ost', '7 West', '8 Ost', '8 Mitte', '8 West', '9'].map((n) => [n.toLowerCase().replace(' ', '_').replace('ü', 'ue'), 'Bezirk ' + n]), ['hagelloch', 'Hagelloch'], ['hirschau', 'Hirschau'], ['sulzau', 'Sulzau']];
  const EIN_BLATT = ['hagelloch', 'sulzau'];      // Papierkarte auf einem einzigen A4-Blatt
  const KARTEN = ['1_nord', '1_sued', '2_ost', '2_west', '3', '4_ost', '4_west', '5_ost', '5_west', '6_ost', '6_west', '7_ost', '7_west', '8_mitte', '8_ost', '8_west', '9', 'hagelloch', 'hirschau', 'sulzau'], name = (b) => (TEAMS.find((t) => t[0] === b) || [b, b])[1];
  // Welcher Bezirk wird geöffnet? Der aus der Adresse (?b=…), sonst der zuletzt offene. Links mit Stand oder Team ohne ?b= stammen aus der Zeit, als es nur 6 West gab.
  const welcher = (suche, anhang, zuletzt) => [new URLSearchParams(suche).get('b'), /^#[gs]=/.test(anhang) ? '6_west' : zuletzt].find((b) => KARTEN.includes(b)) || '6_west';
  const B = { TEAMS, KARTEN, name, welcher, druck: (b) => name(b).replace(/ /g, '_').replace('ü', 'ue') + (EIN_BLATT.includes(b) ? '_A4.pdf' : '_2xA4.pdf') };
  if (typeof module !== 'undefined' && module.exports) module.exports = B; else g.BEZIRKE = B;
})(typeof window !== 'undefined' ? window : globalThis);
