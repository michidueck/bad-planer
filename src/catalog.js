// Maße in cm. w = Breite (entlang der Wand), d = Tiefe (von der Wand in den Raum), h = Höhe.
// elev = Höhe der Unterkante über dem Boden. clearance = Bewegungsfläche vor dem Objekt
// (Richtwerte angelehnt an DIN 18011 – bitte im Einzelfall prüfen).
// mount: 'floor' = kollidiert mit anderen Bodenobjekten, 'wall' = an der Wand (Spiegel, Heizkörper …)

export const CATALOG = [
  { type: 'wc', name: 'WC (wandhängend)', w: 37, d: 55, h: 40, elev: 0, price: 450, color: '#ffffff', clearance: { w: 80, d: 75 }, mount: 'floor' },
  { type: 'sink', name: 'Waschtisch', w: 60, d: 48, h: 17, elev: 68, price: 300, color: '#ffffff', clearance: { w: 90, d: 55 }, mount: 'floor' },
  { type: 'doublesink', name: 'Doppelwaschtisch', w: 120, d: 48, h: 17, elev: 68, price: 650, color: '#ffffff', clearance: { w: 150, d: 55 }, mount: 'floor' },
  { type: 'shower', name: 'Dusche (bodengleich)', w: 90, d: 90, h: 200, elev: 0, price: 1500, color: '#dfe7ea', clearance: { w: 90, d: 75 }, mount: 'floor' },
  { type: 'bathtub', name: 'Badewanne', w: 170, d: 75, h: 58, elev: 0, price: 700, color: '#ffffff', clearance: { w: 90, d: 75 }, mount: 'floor' },
  { type: 'vanity', name: 'Unterschrank', w: 60, d: 45, h: 50, elev: 15, price: 350, color: '#8a6a4f', clearance: { w: 60, d: 50 }, mount: 'floor' },
  { type: 'tallcab', name: 'Hochschrank', w: 40, d: 35, h: 170, elev: 10, price: 400, color: '#8a6a4f', clearance: { w: 40, d: 50 }, mount: 'floor' },
  { type: 'washer', name: 'Waschmaschine', w: 60, d: 60, h: 85, elev: 0, price: 0, color: '#f2f2f2', clearance: { w: 90, d: 90 }, mount: 'floor' },
  { type: 'radiator', name: 'Handtuchheizkörper', w: 50, d: 8, h: 120, elev: 30, price: 280, color: '#e8e8e8', clearance: null, mount: 'wall' },
  { type: 'mirror', name: 'Spiegel(schrank)', w: 60, d: 12, h: 70, elev: 120, price: 200, color: '#b9d3df', clearance: null, mount: 'wall' },
  { type: 'door', name: 'Tür', w: 80, d: 4, h: 200, elev: 0, price: 0, color: '#c9b79c', clearance: { w: 80, d: 80 }, mount: 'wall' },
  { type: 'window', name: 'Fenster', w: 80, d: 4, h: 100, elev: 110, price: 0, color: '#a9d3f0', clearance: null, mount: 'wall' },
]

export const byType = Object.fromEntries(CATALOG.map((c) => [c.type, c]))
