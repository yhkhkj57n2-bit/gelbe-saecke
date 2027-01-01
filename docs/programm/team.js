// Abgleich: alle Handys eines Teams teilen sich denselben Stand. Der Speicher dazu kommt aus konto.js (lager), die Anzeige aus app.js.
(function (g) {
  'use strict';
  const TAKT = 15000;

  // Laufender Abgleich mit einem Speicher (lager): zeit() -> Serverzeit des letzten Schreibens; hole() -> {t, text, marke} oder null, wenn noch nichts da ist;
  // lege(text, marke) -> t, Fehler „inzwischen“, wenn jemand schneller war.
  // eigen(): eigener Stand als Text; nimm(text oder null): fremden Stand einarbeiten, true = hier steht mehr als dort; danach(t): nach jedem eigenen Schreiben;
  // melde(art): 'gut', 'offen' (noch nicht übertragen), 'netz', 'voll', 'neuer' (Karte veraltet), 'verboten', 'abgemeldet'
  function laufend({ lager, eigen, nimm, melde, danach }) {
    let bekannt, offen = true, nr = 0, laeuft = false, nochmal = false, aus = false, wecker = null;
    const sichtbar = () => document.visibilityState === 'visible', plane = (ms) => { clearTimeout(wecker); if (!aus && sichtbar()) wecker = setTimeout(runde, ms); };
    async function runde() {
      if (aus) return; if (laeuft) { nochmal = true; return; } laeuft = true; nochmal = false; clearTimeout(wecker); let art = 'gut';
      try {
        const n = nr;
        if (offen || bekannt === undefined || (await lager.zeit()) !== bekannt) {
          for (let i = 0; ; i++) {
            const r = await lager.hole(); if (aus) return;
            const mehr = nimm(r ? r.text : null); bekannt = r ? r.t : null; if (!mehr) break;
            try { const t = await lager.lege(eigen(), r && r.marke); bekannt = t; if (danach) danach(t); break; } catch (e) { if (e.message !== 'inzwischen' || i > 5) throw e; }      // jemand war schneller: neu holen, zusammenführen, noch einmal
          }
          if (n === nr) offen = false; else nochmal = true;
        }
      } catch (e) { art = { voll: 'voll', version: 'neuer', verboten: 'verboten', abgemeldet: 'abgemeldet' }[e.message] || 'netz'; } finally { laeuft = false; }
      if (aus) return; melde(art === 'gut' && offen ? 'offen' : art); plane(nochmal ? 300 : TAKT);
    }
    const wach = () => { if (sichtbar()) runde(); else if (offen && !laeuft) runde(); };         // beim Weglegen noch schnell abschicken
    document.addEventListener('visibilitychange', wach); window.addEventListener('online', wach); runde();
    return {
      geaendert() { nr++; offen = true; melde('offen'); if (laeuft) nochmal = true; else plane(1000); }, jetzt: runde, offen: () => offen,
      stopp() { aus = true; clearTimeout(wecker); document.removeEventListener('visibilitychange', wach); window.removeEventListener('online', wach); },
    };
  }

  g.TEAM = { laufend };
})(window);
