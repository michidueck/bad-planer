// Maße in cm. w = Breite (entlang der Wand), d = Tiefe (von der Wand in den Raum), h = Höhe.
// elev = Unterkante über dem fertigen Fußboden (OKFF). clearance = Bewegungsfläche vor dem Objekt
// (Richtwerte angelehnt an DIN 18011 – bitte im Einzelfall prüfen).
// mount: 'floor' = steht auf dem Boden (kollidiert), 'wall' = hängt an der Wand, 'opening' = sitzt in der Wand.

export const CATEGORIES = [
  {
    name: 'Bad',
    items: [
      { type: 'wc', name: 'WC (wandhängend)', w: 37, d: 55, h: 40, elev: 0, price: 450, color: '#ffffff', clearance: { w: 80, d: 75 }, mount: 'floor' },
      { type: 'sink', name: 'Waschtisch', w: 60, d: 48, h: 17, elev: 68, price: 300, color: '#ffffff', clearance: { w: 90, d: 55 }, mount: 'floor' },
      { type: 'doublesink', name: 'Doppelwaschtisch', w: 120, d: 48, h: 17, elev: 68, price: 650, color: '#ffffff', clearance: { w: 150, d: 55 }, mount: 'floor' },
      { type: 'shower', name: 'Dusche (bodengleich)', w: 90, d: 90, h: 200, elev: 0, price: 1500, color: '#dfe7ea', clearance: { w: 90, d: 75 }, mount: 'floor' },
      { type: 'bathtub', name: 'Badewanne', w: 170, d: 75, h: 58, elev: 0, price: 700, color: '#ffffff', clearance: { w: 90, d: 75 }, mount: 'floor' },
      { type: 'vanity', name: 'Unterschrank', w: 60, d: 45, h: 50, elev: 15, price: 350, color: '#8a6a4f', clearance: null, mount: 'floor' },
      { type: 'tallcab', name: 'Hochschrank', w: 40, d: 35, h: 170, elev: 10, price: 400, color: '#8a6a4f', clearance: { w: 40, d: 50 }, mount: 'floor' },
      { type: 'washer', name: 'Waschmaschine', w: 60, d: 60, h: 85, elev: 0, price: 0, color: '#f2f2f2', clearance: { w: 90, d: 90 }, mount: 'floor' },
      { type: 'radiator', name: 'Handtuchheizkörper', w: 50, d: 8, h: 120, elev: 30, price: 280, color: '#e8e8e8', clearance: null, mount: 'wall' },
      { type: 'mirror', name: 'Spiegel(schrank)', w: 60, d: 12, h: 70, elev: 120, price: 200, color: '#b9d3df', clearance: null, mount: 'wall' },
      { type: 'prewall', name: 'Vorwand / Kasten', w: 120, d: 20, h: 115, elev: 0, price: 250, color: '#eeeae4', clearance: null, mount: 'floor' },
    ],
  },
  {
    name: 'Küche',
    items: [
      { type: 'kitchen_base', name: 'Unterschrank', w: 60, d: 60, h: 90, elev: 0, price: 300, color: '#e9e4dc', clearance: { w: 60, d: 120 }, mount: 'floor' },
      { type: 'kitchen_sink', name: 'Spülenschrank', w: 80, d: 60, h: 90, elev: 0, price: 450, color: '#e9e4dc', clearance: { w: 80, d: 120 }, mount: 'floor' },
      { type: 'hob', name: 'Herd / Kochfeld', w: 60, d: 60, h: 90, elev: 0, price: 700, color: '#e9e4dc', clearance: { w: 60, d: 120 }, mount: 'floor' },
      { type: 'dishwasher', name: 'Geschirrspüler', w: 60, d: 60, h: 90, elev: 0, price: 500, color: '#e9e4dc', clearance: null, mount: 'floor' },
      { type: 'fridge', name: 'Kühlschrank (hoch)', w: 60, d: 65, h: 200, elev: 0, price: 800, color: '#f2f2f2', clearance: null, mount: 'floor' },
      { type: 'kitchen_wall', name: 'Hängeschrank', w: 60, d: 35, h: 70, elev: 145, price: 200, color: '#e9e4dc', clearance: null, mount: 'wall' },
      { type: 'table', name: 'Esstisch', w: 160, d: 90, h: 75, elev: 0, price: 400, color: '#a47c55', clearance: null, mount: 'floor' },
      { type: 'chair', name: 'Stuhl', w: 45, d: 50, h: 90, elev: 0, price: 80, color: '#5c5c5c', clearance: null, mount: 'floor' },
    ],
  },
  {
    name: 'Wohnen',
    items: [
      { type: 'sofa', name: 'Sofa (3-Sitzer)', w: 210, d: 95, h: 85, elev: 0, price: 900, color: '#7d8b99', clearance: null, mount: 'floor' },
      { type: 'armchair', name: 'Sessel', w: 85, d: 85, h: 85, elev: 0, price: 400, color: '#7d8b99', clearance: null, mount: 'floor' },
      { type: 'coffeetable', name: 'Couchtisch', w: 110, d: 60, h: 42, elev: 0, price: 150, color: '#a47c55', clearance: null, mount: 'floor' },
      { type: 'tvboard', name: 'TV-Board', w: 180, d: 40, h: 50, elev: 0, price: 300, color: '#3f3f3f', clearance: null, mount: 'floor' },
      { type: 'shelf', name: 'Regal', w: 80, d: 35, h: 190, elev: 0, price: 150, color: '#d8c3a5', clearance: null, mount: 'floor' },
      { type: 'rug', name: 'Teppich', w: 200, d: 140, h: 1, elev: 0, price: 150, color: '#c9b8a3', clearance: null, mount: 'floor' },
    ],
  },
  {
    name: 'Schlafen & Arbeiten',
    items: [
      { type: 'bed', name: 'Doppelbett 180×200', w: 190, d: 210, h: 50, elev: 0, price: 800, color: '#d6d0c4', clearance: null, mount: 'floor' },
      { type: 'bed', name: 'Einzelbett 90×200', w: 100, d: 210, h: 50, elev: 0, price: 350, color: '#d6d0c4', clearance: null, mount: 'floor' },
      { type: 'nightstand', name: 'Nachttisch', w: 45, d: 40, h: 50, elev: 0, price: 100, color: '#a47c55', clearance: null, mount: 'floor' },
      { type: 'wardrobe', name: 'Kleiderschrank', w: 150, d: 60, h: 220, elev: 0, price: 700, color: '#f0ece4', clearance: { w: 150, d: 80 }, mount: 'floor' },
      { type: 'dresser', name: 'Kommode', w: 100, d: 45, h: 85, elev: 0, price: 300, color: '#f0ece4', clearance: null, mount: 'floor' },
      { type: 'desk', name: 'Schreibtisch', w: 140, d: 70, h: 75, elev: 0, price: 300, color: '#d8c3a5', clearance: { w: 100, d: 80 }, mount: 'floor' },
      { type: 'chair', name: 'Bürostuhl', w: 60, d: 60, h: 110, elev: 0, price: 200, color: '#333333', clearance: null, mount: 'floor' },
    ],
  },
  {
    name: 'Bauteile',
    items: [
      { type: 'door', name: 'Tür', w: 88, d: 14, h: 201, elev: 0, price: 0, color: '#c9b79c', clearance: { w: 88, d: 80 }, mount: 'opening' },
      { type: 'window', name: 'Fenster', w: 100, d: 14, h: 120, elev: 90, price: 0, color: '#a9d3f0', clearance: null, mount: 'opening' },
      { type: 'heater', name: 'Heizkörper', w: 100, d: 10, h: 60, elev: 15, price: 300, color: '#f4f4f4', clearance: null, mount: 'wall' },
      { type: 'box', name: 'Box (frei)', w: 60, d: 60, h: 60, elev: 0, price: 0, color: '#bfc7cf', clearance: null, mount: 'floor' },
    ],
  },
]

export const CATALOG = CATEGORIES.flatMap((c) => c.items.map((i) => ({ ...i, key: c.name + ':' + i.name, category: c.name })))
export const byKey = Object.fromEntries(CATALOG.map((c) => [c.key, c]))
export const byType = Object.fromEntries(CATALOG.map((c) => [c.type, c]))

// Anschlüsse (Wasser, Abwasser, Strom, Heizung …). mount: wall | floor | ceiling. h = Standardhöhe über OKFF.
export const CONNECTIONS = [
  { type: 'kw', name: 'Kaltwasser', code: 'KW', color: '#2f7cf6', mount: 'wall', h: 55 },
  { type: 'ww', name: 'Warmwasser', code: 'WW', color: '#e0453a', mount: 'wall', h: 55 },
  { type: 'aw', name: 'Abwasser DN 50', code: 'AW', color: '#7a5a3c', mount: 'wall', h: 50 },
  { type: 'aw100', name: 'WC-Abwasser DN 100', code: 'AW100', color: '#5a3f28', mount: 'wall', h: 23 },
  { type: 'drain', name: 'Bodenablauf', code: 'BA', color: '#5a3f28', mount: 'floor', h: 0 },
  { type: 'socket', name: 'Steckdose', code: 'SD', color: '#f0a020', mount: 'wall', h: 30 },
  { type: 'socket_hi', name: 'Steckdose (über Arbeitsplatte)', code: 'SD', color: '#f0a020', mount: 'wall', h: 115 },
  { type: 'switch', name: 'Lichtschalter', code: 'LS', color: '#c48a00', mount: 'wall', h: 105 },
  { type: 'light_wall', name: 'Wandauslass Licht', code: 'WL', color: '#e6c229', mount: 'wall', h: 200 },
  { type: 'light_ceil', name: 'Deckenauslass Licht', code: 'DL', color: '#e6c229', mount: 'ceiling', h: 0 },
  { type: 'power400', name: 'Herdanschluss 400 V', code: '400V', color: '#b8452b', mount: 'wall', h: 50 },
  { type: 'net', name: 'Netzwerk / TV', code: 'LAN', color: '#3bb273', mount: 'wall', h: 30 },
  { type: 'heat', name: 'Heizung VL/RL', code: 'HZ', color: '#c2185b', mount: 'wall', h: 15 },
  { type: 'gas', name: 'Gas', code: 'GAS', color: '#d4b000', mount: 'wall', h: 50 },
  { type: 'vent', name: 'Lüftung / Abluft', code: 'LÜ', color: '#7e8a95', mount: 'wall', h: 220 },
]
export const connByType = Object.fromEntries(CONNECTIONS.map((c) => [c.type, c]))
