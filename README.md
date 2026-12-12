# Raum-Planer

Web-Tool, um Räume selbst zu zeichnen und einzurichten: Grundriss zeichnen, Estrich festlegen, Möbel und Anschlüsse platzieren, Fliesenflächen festlegen und den Material­bedarf berechnen. Ist aus dem früheren Bad-Planer entstanden.

## Funktionen

- **Räume zeichnen** im 2D-Grundriss: als Rechteck aufziehen oder als Polygon Ecke für Ecke (L-Formen, Nischen, Schrägen). Beim Polygon lassen sich Längen eintippen (Zahl + Enter), Shift erlaubt freie Winkel. Ecken ziehen, Ecken einfügen (Mittelpunkt ziehen) und löschen (Doppelklick). Wandmaße im Plan anklicken und neue Länge eingeben. Mehrere Räume pro Projekt, Wanddicke je Raum.
- **Estrich**: Stärke je Raum eingeben, abweichende Bereiche (Gefälle, Dusche …) als **Estrichzone** zeichnen. Berechnet Volumen (m³) und Säcke. Belagstärke und lichte Raumhöhe werden berücksichtigt (Höhen von Objekten und Anschlüssen gelten ab OKFF).
- **Möbel & Objekte** in Kategorien (Bad, Küche, Wohnen, Schlafen & Arbeiten, Bauteile wie Tür/Fenster/Heizkörper). Ziehen in 2D oder 3D, rasten an Wänden ein, frei drehbar.
- **Fixieren**: Räume, Möbel, Anschlüsse und Flächen einzeln (Taste L / Schloss-Knopf) oder alle auf einmal fixieren. Fixierte Elemente lassen sich anklicken, aber nicht verschieben, drehen oder löschen.
- **Anschlüsse**: Kalt-/Warmwasser, Abwasser DN 50/100, Bodenablauf, Steckdosen, Schalter, Licht (Wand/Decke), Herd 400 V, Netzwerk, Heizung, Gas, Lüftung. Wandanschlüsse rasten auf der Wand ein; Lage wird als „Abstand ab Ecke“ und „Höhe über OKFF“ angezeigt und lässt sich genau eingeben.
- **Fliesen**: Fliesensorten anlegen (Format, Fuge, Stärke, Verschnitt, Paketgröße, Preis). Bodenflächen zeichnen oder „Boden komplett fliesen“, Wandflächen je Wand mit Höhe von/bis oder „Alle Wände fliesen bis …“. Türen und Fenster werden abgezogen. Ergebnis: m² netto, m² inkl. Verschnitt, **Stückzahl**, Pakete, dazu Richtwerte für Fliesenkleber und Fugenmörtel.
- **Prüfung**: Kollisionen und Bewegungsflächen (Richtwerte nach DIN 18011).
- **Kosten**: Objekte, Fliesen (nach Paketen), Estrich pro m², Handwerker.
- **Ansichten**: Grundriss, 2D + 3D nebeneinander, 3D (vordere Wände automatisch ausgeblendet, alternativ alle oder niedrige Wände).
- **Varianten** (z. B. Bestand / Neu), **Rückgängig/Wiederholen** (Strg+Z / Strg+Y).
- **Speichern**: automatisch im Browser, Export/Import als JSON, Grundriss als SVG, 3D-Bild als PNG, **Materialliste als CSV** (Fliesen, Estrich, Anschlüsse, Objekte).

## Bedienung (Kurzfassung)

| Aktion | So geht's |
| --- | --- |
| Raum zeichnen | „▭ Raum“, dann Rechteck aufziehen oder „Polygon“ und Ecken klicken |
| Länge eintippen | beim Polygon Zahl tippen, Enter (Richtung = Maus) |
| Polygon schließen | ersten Punkt anklicken oder Enter |
| Wandlänge ändern | Raum auswählen, Maß im Plan anklicken |
| Objekt drehen / löschen / fixieren | R / Entf / L |
| Verschieben in 1-cm-Schritten | Pfeiltasten (mit Shift 10 cm) |
| Ansicht verschieben / zoomen | leere Fläche ziehen / Mausrad |

## Starten

```bash
npm install
npm run dev
```

Dann http://localhost:5173 öffnen. `npm run build` erzeugt eine statische Version in `dist/`, `npm test` prüft die Mengenberechnung.

## Technik

React 19, Vite, Three.js über `@react-three/fiber` und `@react-three/drei`, Zustand für den State. Alle Maße intern in cm. Der Grundriss ist ein SVG-Editor (`src/components/Plan2D.jsx`), Geometrie in `src/geometry.js`, Mengen in `src/calc.js`.

## Ideen für später

- Verlegeplan: Fliesenraster mit Startpunkt/Versatz (Halbverband, diagonal) und Schnittfliesen zählen
- Dachschrägen und Deckenhöhen je Bereich
- Estrich mit Gefälle (z. B. 2 % zum Bodenablauf) und Dämmschicht im Bodenaufbau
- Elektro-/Sanitärplan als druckbares PDF mit Bemaßung
- Wände zwischen Räumen gemeinsam nutzen statt doppelt
- Teilen-Link für Handwerker
