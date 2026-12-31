# Verteilkarten Gelbe Säcke, Tübingen

Karten für die jährliche Verteilung der gelben Säcke: zum Ausdrucken und fürs Handy. Beide entstehen aus denselben Daten.

**Stand 31.12.2026:** Bezirk 6 West (Derendingen) ist fertig zum Testen. Offen: 16 weitere Bezirke, Hirschau, Hagelloch, Sulzau.

- **Handy-Karte:** https://yhkhkj57n2-bit.github.io/gelbe-saecke/ (GitHub Pages, Ordner `docs/`)
- **Druckkarte:** [docs/druck/Bezirk_6_West_2xA4.pdf](docs/druck/Bezirk_6_West_2xA4.pdf), zwei A4-Blätter quer, zusammengeklebt 297 × 401 mm

## Was die Handy-Karte kann
- eigener Standort, Suche nach Straße und Hausnummer, läuft nach dem ersten Öffnen auch ohne Netz
- Straße antippen und auf „erledigt“ setzen, Fortschritt in Hausnummern
- Problemstellen rot umrandet, mit Kommentaren; mit dem Finger neu einkreisen oder neue anlegen
- „Teilen“ verschickt den Stand als Nachricht mit Link; wer den Link öffnet, führt beide Stände zusammen

Es gibt keinen Server und keine Anmeldung. Alles bleibt auf dem Handy, bis es jemand verschickt. **Bitte keine Namen oder Telefonnummern in Kommentare schreiben**, dieses Repository ist öffentlich.

## Regeln
- Ein Haus gehört zu dem Bezirk, in dem seine Straße liegt. Die dicke Linie liegt neben der Straße.
- Zwei A4-Blätter je Bezirk, Maßstab etwa 1:4.700.
- Problemstellen werden als Straße mit ihren Häusern oder als Gebäudegruppe umrandet. In 6 West sind sie noch nicht mit allen Erfahrenen abgestimmt.

## Aufbau
| Ort | Inhalt |
| --- | --- |
| `bezirke/6_west.json` | alles, was den Bezirk ausmacht: alte Linie (EPSG:25832), Blattaufteilung, Problemstellen, Korrekturen, Notizen |
| `bezirke/6_west_*.json` | berechnet: Grenze, Adressen, Wohneinheiten, Problemstellen, Straßenabschnitte |
| `bezirke/passung/` | Einpassung der alten Blätter ins Koordinatennetz |
| `skripte/` | Berechnung und Kartenbau |
| `docs/` | die Handy-Karte, so wie sie im Netz steht |
| `test/` | Tests der Handy-Karte |
| `daten/`, `ausgabe/` | Kartengrundlagen und Zwischenergebnisse, nicht im Repository |

## Karten bauen
Python-Pakete: pyarrow shapely pyproj numpy scipy opencv-python-headless scikit-image networkx pillow fonttools; Node mit Playwright.

    cd skripte; mkdir -p ../ausgabe
    python grenze.py ../bezirke/6_west.json            # Bezirksgrenze und Zuordnung der Häuser
    python wohneinheiten.py ../bezirke/6_west.json     # Schätzung aus dem Zensus
    python problemstellen.py ../bezirke/6_west.json    # rote Umrandungen
    python abschnitte.py ../bezirke/6_west.json        # Straßenabschnitte zum Abhaken
    python karte.py ../bezirke/6_west.json ../ausgabe/6_west
    node drucken.js ../ausgabe/6_west.html ../docs/druck/Bezirk_6_West_2xA4.pdf
    python webkarte.py ../bezirke/6_west.json          # schreibt docs/daten/6_west.json

- Ausgaben von `grenze.py` und `abschnitte.py` nicht mit `head` abschneiden, sonst fehlen die Ergebnisdateien.
- `karte.py` meldet am Ende fehlende Hausnummern und Straßennamen; beide Listen müssen leer sein.
- `abschnitte.py` behält die Kennungen der Abschnitte bei. `6_west_abschnitte.json` deshalb nie löschen, sonst passen verschickte Stände nicht mehr.

### Problemstellen beschreiben
In `bezirke/6_west.json` unter `problemstellen`: `haeuser` (Straße, wahlweise `nummern` oder `ohne`), `strassen` (deren Verlauf mit umrandet wird), wahlweise `schluss` (Lücken bis zu dieser Breite schließen, m) und `rand` (Abstand der Linie, m). Ein von Hand gezeichneter `umriss` geht vor.

### Änderungen vom Handy übernehmen
Die Nachricht aus „Teilen“ in eine Datei legen, dann:

    python uebernehmen.py ../bezirke/6_west.json nachricht.txt

Das übernimmt Umrisse, Namen, neue und entfernte Problemstellen und Kommentare. Danach Problemstellen, Druckkarte und Handy-Karte neu bauen.

## Veröffentlichen
Jeder Push auf `main` geht nach ein bis zwei Minuten von selbst online (GitHub Pages: Branch `main`, Ordner `/docs`). Handys holen sich die neue Fassung beim nächsten Öffnen mit Netz. Häkchen und Kommentare bleiben dabei erhalten.

## Testen
    node test/alle.js                 # alle Tests im nachgestellten Handy, gut eine Minute
    node test/alle.js "iPhone 13"      # dasselbe mit anderer Bildschirmgröße (Chromium, kein echtes Safari)
    node test/logik.js                # nur der Rechenteil
    SEITE=https://yhkhkj57n2-bit.github.io/gelbe-saecke/ node test/alle.js      # die veröffentlichte Karte prüfen
    node test/server.js 8080          # Karte am eigenen Rechner: http://localhost:8080/gelbe-saecke/

## Kartengrundlagen laden (nach `daten/`)
Overture Maps, Ausgabe 2026-12-16.0, Ausschnitt 8.93,48.465,9.17,48.60 (Sulzau liegt außerhalb, Ausschnitt dafür erweitern):

    python skripte/daten_holen/fetch.py addresses address daten/address.parquet
    python skripte/daten_holen/fetch.py buildings building daten/building.parquet
    python skripte/daten_holen/fetch.py transportation segment daten/segment.parquet
    python skripte/daten_holen/fetch.py base land daten/land.parquet
    python skripte/daten_holen/fetch.py base land_use daten/land_use.parquet
    python skripte/daten_holen/fetch.py base water daten/water.parquet

Zensus 2022, 100-m-Gitter: `https://raw.githubusercontent.com/JsLth/z22data/main/z22_data_100m/`, Dateien `dwelling_building_size_1` bis `_10` als `z22_dbs_1` bis `_10.parquet` und `households_0` als `z22_households_0.parquet`. Wohneinheiten = Summe der zehn Gebäudegrößen.

## Neues Blatt übernehmen
1. `pdftoppm -r 300 -f SEITE -l SEITE -gray -png Gebiete_Details.pdf blatt`, Blatt aufrecht drehen.
2. Grob einpassen: `python skripte/scan/autopass2.py blatt.png init.json 9.02,48.485,9.07,48.525 1950,1250,3100,2300 503800,5372600 -50,50 350` (Ausschnitt in Grad, Bildbereich in Pixeln, Mitte in UTM, Drehbereich, Suchweite).
3. Fein einpassen: `python skripte/scan/feinpass.py blatt.png init.json fein.json AUSSCHNITT BILDBEREICH`; Restfehler lag bisher bei rund 1 m.
4. Prüfen: `python skripte/scan/overlay.py blatt.png fein.json pruefung.png AUSSCHNITT x0,y0,x1,y1 0.5`.
5. Dicke Linie herauslösen: `python skripte/scan/linie.py blatt.png linie.png 15`, dann wie in `scan/vektor.py` in Koordinaten umrechnen und als `alte_linie` in die Bezirksdatei schreiben.
6. Grenze rechnen, Karte bauen, Kontrollblatt mit `kontrolle.py` und `kontrollblatt.js` erzeugen.

Kleine Nebenkarten auf den alten Blättern (wie der Südzipfel) lassen sich nicht automatisch einpassen; dafür Häuser von Hand zuordnen, siehe `scan/sued_fit.py`. Die alten Blätter selbst gehören nicht in dieses Repository.

## Quellen und Lizenzen
- Straßen, Gebäude, Flächen: © [OpenStreetMap-Mitwirkende](https://www.openstreetmap.org/copyright), Open Database License (ODbL), über [Overture Maps Foundation](https://overturemaps.org). Die daraus abgeleiteten Dateien in `bezirke/` und `docs/daten/` stehen ebenfalls unter der ODbL.
- Hausnummern: Datenquelle LGL, [www.lgl-bw.de](https://www.lgl-bw.de), [dl-de/by-2-0](https://www.govdata.de/dl-de/by-2-0), bearbeitet.
- Wohneinheiten: Schätzung aus dem Zensus 2022, © Statistisches Bundesamt, BKG, dl-de/by-2-0.
- [MapLibre GL JS](https://maplibre.org) 5.24.2 (BSD-3-Clause) und Roboto Condensed (SIL Open Font License), Lizenztexte liegen bei den Dateien.
