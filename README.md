# Verteilkarten Gelbe Säcke, Tübingen

Karten für die jährliche Verteilung der gelben Säcke: zum Ausdrucken und fürs Handy. Beide entstehen aus denselben Daten.

**Stand 31.12.2026:** Bezirk 6 West (Derendingen) ist fertig zum Testen. Offen: 16 weitere Bezirke, Hirschau, Hagelloch, Sulzau.

- **Handy-Karte:** https://yhkhkj57n2-bit.github.io/gelbe-saecke/ (GitHub Pages, Ordner `docs/`)
- **Druckkarte:** [docs/druck/Bezirk_6_West_2xA4.pdf](docs/druck/Bezirk_6_West_2xA4.pdf), zwei A4-Blätter quer, zusammengeklebt 297 × 401 mm

## Was die Handy-Karte kann
- eigener Standort, Suche nach Straße und Hausnummer, läuft nach dem ersten Öffnen auch ohne Netz
- Haus oder Straße antippen und auf „erledigt“ setzen, Fortschritt in Wohneinheiten
- Säcke ausgegangen: „Nur bis Nr. … erledigt“, wahlweise vom anderen Ende her oder nur eine Straßenseite
- Straßenabschnitte anpassen: an einem Haus teilen, Straßenseiten trennen, Häuser dazunehmen oder wegnehmen
- Problemstellen rot umrandet, mit Kommentaren; mit dem Finger einkreisen, daraus wird eine saubere Form
- Umschalten zwischen Karte und Luftbild, die Markierungen bleiben dieselben
- Team: alle Handys gleichen sich von selbst ab. Ohne Team verschickt „Teilen“ den Stand als Nachricht mit Link

Ohne Team bleibt alles auf dem Handy, bis es jemand verschickt. Der eigene Standort wird nie übertragen. **Bitte keine Namen oder Telefonnummern in Kommentare schreiben**: Beim Übernehmen in die Grundkarte landen Kommentare in diesem öffentlichen Repository.

### iPhone: Standort vom Home-Bildschirm
Als eigene App gestartet, sperrt das iPhone den Standort oft auch dann, wenn er erlaubt ist. Deshalb soll das Symbol die Karte in Safari öffnen: in Safari Teilen → „Zum Home-Bildschirm“, dort den Schalter „Als Web-App öffnen“ ausschalten. Die Karte erklärt das selbst, sobald der Standort gesperrt ist, und nimmt den Stand mit nach Safari.

## Team-Abgleich
- `docs/programm/team.js` benutzt eine Firebase Realtime Database über einfache Netzaufrufe, ohne Google-Skripte. Eingestellt ist zurzeit die Datenbank des Strom-Beraters (kostenloser Tarif, Standort Belgien). Für den Dauerbetrieb des Vereins ist ein eigenes Firebase-Projekt besser: Adresse in `docs/programm/team.js` und in der CSP in `docs/index.html` austauschen.
- Der Team-Code (16 Zeichen) verlässt die Handys nur in der Einladung. Aus ihm entstehen Schlüssel und Ablageort (PBKDF2, 300.000 Runden), gespeichert wird nur Verschlüsseltes (AES-GCM). Wer den Code hat, sieht alles und kann alles ändern.
- Alle 15 Sekunden fragt die sichtbare Karte nur die Uhrzeit der letzten Änderung ab. Gleichzeitige Änderungen werden je Haus, Abschnitt und Problemstelle zusammengeführt, die jüngere gilt. Geschrieben wird nur auf den Stand, den das Handy gerade gelesen hat (`if-match`); war ein anderes schneller, holt es neu und führt noch einmal zusammen.
- Nötige Regeln der Datenbank:

```json
{"rules":{"raum":{"$id":{".read":true,".write":"$id.length === 64",".validate":"newData.hasChildren(['t','d'])",
  "t":{".validate":"newData.val() === now"},"d":{".validate":"newData.isString() && newData.val().length < 30000"},"$anderes":{".validate":false}}}}}
```

## Regeln
- Ein Haus gehört zu dem Bezirk, in dem seine Straße liegt. Die dicke Linie liegt neben der Straße.
- Kreßbach gehört nicht zu 6 West (entschieden am 31.12.2026, kann sich noch ändern). Kommt es doch dazu: die Fläche in `bezirke/6_west.json` unter `zusatzflaechen` eintragen (EPSG:25832) und die Karten neu bauen.
- Zwei A4-Blätter je Bezirk, Maßstab etwa 1:4.700.
- Wohneinheiten sind geschätzt: Der Zensus 2022 nennt je 100-m-Feld die Wohnungen und die Gebäude nach Größe, verteilt wird nach Geschossfläche. Jedes Wohnhaus zählt mindestens 1, Garagen, Schulen und Gewerbe zählen 0.
- Problemstellen werden als Straße mit ihren Häusern oder als Gebäudegruppe umrandet. In 6 West sind sie noch nicht mit allen Erfahrenen abgestimmt.

## Aufbau
| Ort | Inhalt |
| --- | --- |
| `bezirke/6_west.json` | alles, was den Bezirk ausmacht: alte Linie (EPSG:25832), Blattaufteilung, Problemstellen, Korrekturen, Notizen |
| `bezirke/6_west_*.json` | berechnet: Grenze, Adressen, Wohneinheiten, Problemstellen, Straßenabschnitte |
| `bezirke/passung/` | Einpassung der alten Blätter ins Koordinatennetz |
| `skripte/` | Berechnung und Kartenbau |
| `docs/` | die Handy-Karte, so wie sie im Netz steht. In `programm/`: `logik.js` (Stand, Zählen, Zusammenführen), `formen.js` (Umrisse), `team.js` (Abgleich), `luftbild.js` (Fotos holen und aufheben), `app.js` (Bedienung) |
| `test/` | Tests der Handy-Karte |
| `daten/`, `ausgabe/` | Kartengrundlagen und Zwischenergebnisse, nicht im Repository |

## Karten bauen
Python-Pakete: pyarrow shapely pyproj numpy scipy opencv-python-headless scikit-image networkx pillow fonttools; Node mit Playwright. In der Cloud-Umgebung „gelbe-saecke“ liegen sie schon bereit: `. /opt/karten/bin/activate`.

    cd skripte; mkdir -p ../ausgabe
    python grenze.py ../bezirke/6_west.json            # Bezirksgrenze und Zuordnung der Häuser
    python wohneinheiten.py ../bezirke/6_west.json     # Schätzung aus dem Zensus, je Hausnummer
    python problemstellen.py ../bezirke/6_west.json    # rote Umrandungen
    python abschnitte.py ../bezirke/6_west.json        # Straßenabschnitte zum Abhaken
    python luftbild.py ../bezirke/6_west.json          # Aufnahmedatum der Luftbilder, fragt beim Landesamt nach
    python karte.py ../bezirke/6_west.json ../ausgabe/6_west
    node drucken.js ../ausgabe/6_west.html ../docs/druck/Bezirk_6_West_2xA4.pdf
    python webkarte.py ../bezirke/6_west.json          # schreibt docs/daten/bezirk-6_west.json
    node fassung.js                                    # neue Fassung: nach jeder Änderung in docs/ nötig

- `webkarte.py` benutzt `reihenfolge.py`: Reihenfolge der Häuser entlang der Straße und Straßenseite, nötig für „bis Nr. …“ und zum Teilen.
- Ausgaben von `grenze.py` und `abschnitte.py` nicht mit `head` abschneiden, sonst fehlen die Ergebnisdateien.
- `karte.py` meldet am Ende fehlende Hausnummern und Straßennamen; beide Listen müssen leer sein.
- `abschnitte.py` behält die Kennungen der Abschnitte bei. `6_west_abschnitte.json` deshalb nie löschen, sonst passen verschickte Stände nicht mehr.

### Problemstellen beschreiben
In `bezirke/6_west.json` unter `problemstellen`: `haeuser` (Straße, wahlweise `nummern` oder `ohne`), `strassen` (deren Verlauf mit umrandet wird), wahlweise `schluss` (Lücken bis zu dieser Breite schließen, m) und `rand` (Abstand der Linie, m). Ein von Hand gezeichneter `umriss` geht vor.

### Änderungen vom Handy übernehmen
Die Nachricht aus „Teilen“ → „Stand als Nachricht schicken“ in eine Datei legen, dann:

    python uebernehmen.py ../bezirke/6_west.json nachricht.txt

Das übernimmt Umrisse, Namen, neue und entfernte Problemstellen und Kommentare. Danach Problemstellen, Druckkarte und Handy-Karte neu bauen. Eigene Abschnitte bleiben in den Handys, sie werden noch nicht in die Grundkarte übernommen.

## Veröffentlichen
Vorher `node skripte/fassung.js` aufrufen, sonst bleiben die Handys bei der alten Fassung. Jeder Push auf `main` geht nach ein bis zwei Minuten von selbst online (GitHub Pages: Branch `main`, Ordner `/docs`).

Die Karte startet immer aus der Ablage auf dem Handy, also auch bei schlechtem Netz sofort. Eine neue Fassung lädt das Handy im Hintergrund und wechselt erst, wenn alle Dateien vollständig da sind (`docs/sw.js`): beim nächsten Öffnen von selbst, mitten in der Arbeit nur auf Tipp. Häkchen, Abschnitte und Kommentare bleiben dabei erhalten. Häkchen hängen an Straße und Hausnummer, nicht am Abschnitt.

## Luftbild
Die Taste über + und − schaltet zwischen Karte und Luftbild um, das Handy merkt sich die Wahl. Voreingestellt ist die Karte, gedruckt wird immer die Karte.

- Quelle: Luftbilder des Landes mit 20 cm Auflösung, `https://owsproxy.lgl-bw.de/owsproxy/ows/WMS_LGL-BW_ATKIS_DOP_20_C`, Ebene `IMAGES_DOP_20_RGB`. Das Handy holt sie direkt dort, aber erst, wenn jemand umschaltet. Ein Bildschirm sind rund 0,25 MB, ganz 6 West in allen Stufen rund 31 MB.
- Aufgenommen: Derendingen, Hirschau, Sulzau August 2025; Hagelloch, Waldhäuser Ost, Lustnau Mai 2026. `luftbild.py` trägt das Datum in die Bezirksdatei ein, die Karte zeigt es an.
- `luftbild.js` hebt bis zu 600 angesehene Bilder auf dem Handy auf (rund 35 MB, die ältesten gehen zuerst). Sie sind auch ohne Netz da und bleiben bei einer neuen Fassung erhalten. Kommt ein Bild nicht, zeigt die Karte so lange, was in gröberer oder feinerer Stufe schon da ist, und fragt nach ein paar Sekunden wieder nach.
- Häuser, Häkchen, Abschnitte und Problemstellen sind Koordinaten und liegen unverändert auf dem Foto, nur die Farben wechseln (`LUFTFARBEN` in `app.js`). Straßen und Wege bleiben als feine Linien stehen: Unter Bäumen sieht man sie auf dem Foto sonst nicht, zum Beispiel das Waldsträßchen am Bläsibad.

## Testen
    node test/alle.js                 # alle Tests im nachgestellten Handy, ein bis zwei Minuten
    node test/handy.js team           # nur eine Gruppe; ohne Angabe werden die Gruppen aufgelistet
    node test/alle.js "iPhone 13"      # dasselbe mit anderer Bildschirmgröße (Chromium, kein echtes Safari)
    LUFT=1 node test/alle.js          # alle Tests im Luftbild-Modus, mit nachgestelltem Landesamt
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

Zensus 2022, 100-m-Gitter: `https://raw.githubusercontent.com/JsLth/z22data/main/z22_data_100m/`, Dateien `dwelling_building_size_1` bis `_10` als `z22_dbs_1` bis `_10.parquet` (Wohnungen je Gebäudegröße), `building_dwellings_1` bis `_5` als `z22_bd_1` bis `_5.parquet` (Gebäude je Zahl der Wohnungen) und `households_0` als `z22_households_0.parquet`.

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
- Luftbilder: Datenquelle LGL, [www.lgl-bw.de](https://www.lgl-bw.de), Digitale Orthophotos 20 cm, [dl-de/by-2-0](https://www.govdata.de/dl-de/by-2-0). Sie liegen nicht in diesem Repository.
- Wohneinheiten: Schätzung aus dem Zensus 2022, © Statistisches Bundesamt, BKG, dl-de/by-2-0.
- [MapLibre GL JS](https://maplibre.org) 5.24.2 (BSD-3-Clause) und Roboto Condensed (SIL Open Font License), Lizenztexte liegen bei den Dateien.
