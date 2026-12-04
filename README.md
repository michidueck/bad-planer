# Bad-Planer

Web-Tool, um eine Bad-Sanierung als 3D-Raum zu planen: Raummaße eingeben, Fotos und Skizzen als Referenz hochladen, Sanitärobjekte platzieren und Varianten vergleichen.

## Funktionen (MVP)

- **Raum aus Maßen**: Breite, Länge und Höhe in cm eingeben; der Raum wird live in 3D aufgebaut.
- **Automatische Erkennung (Claude)**, getrennt nach Bildart:
  - **Skizzen → Grundriss**: Raummaße, Türen und Fenster werden aus Skizzen/Grundrissen gelesen; die Skizze wird unterlegt.
  - **Fotos → Einrichtung**: WC, Dusche, Waschtisch usw. werden auf Fotos erkannt und im bekannten Grundriss platziert. Ändert sich der Grundriss, werden die Fotos neu eingeordnet.
  - Ergebnisse landen in der Variante „Aus Bildern“. In der Claude-Ansicht ohne Einrichtung; lokal mit eigenem Anthropic-API-Key im Browser.
- **Objekte**: WC, Waschtisch, Doppelwaschtisch, Dusche, Badewanne, Unterschrank, Hochschrank, Waschmaschine, Handtuchheizkörper, Spiegel, Tür, Fenster. Per Maus verschieben (rastet an Wänden ein), drehen (R), duplizieren (Strg+D), löschen (Entf), Maße/Farbe/Preis anpassen.
- **Prüfung**: Kollisionen und **Bewegungsflächen** vor WC, Dusche, Waschtisch usw. (Richtwerte nach DIN 18011, editierbar) werden geprüft und farbig angezeigt.
- **Fliesen & Farben**: Boden- und Wandfliesen (Farbe, Fuge, Format, Fliesenhöhe) und Wandfarbe live ändern.
- **Kostenschätzung**: Objekte + Fliesenflächen (inkl. 10 % Verschnitt) + Pauschale für Handwerker.
- **Vorher/Nachher**: Varianten anlegen („Bestand“ → „Neu“) und per Tab vergleichen.
- **Ansichten**: 3D (vordere Wände werden ausgeblendet), Draufsicht, Innenansicht.
- **Speichern**: automatisch im Browser, dazu Export/Import als JSON und Screenshot als PNG.

## Starten

```bash
npm install
npm run dev
```

Dann http://localhost:5173 öffnen. `npm run build` erzeugt eine statische Version in `dist/` (z. B. für GitHub Pages).

## Technik

React 19, Vite, Three.js über `@react-three/fiber` und `@react-three/drei`, Zustand für den State. Alle Maße intern in cm.

## Ideen für später

- Erkennung von nicht-rechteckigen Räumen, Fenstern/Türen aus mehreren Fotos kombinieren
- Grundrisse mit Ecken/Nischen (Polygon statt Rechteck), Dachschrägen, Vorwand
- Fliesenspiegel/Verlegeplan und Materialliste zum Ausdrucken
- Echte Produktmodelle (GLTF) und Herstellerkataloge
- Barrierefrei-Modus (DIN 18040-2)
- Teilen-Link für Handwerker
