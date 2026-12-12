// Mengenberechnung für Fliesen und Estrich. Flächen in cm² intern, Ausgabe in m².
import { polyArea, wallInfo, roomAt } from './geometry.js'

// Fläche einer Wand-Fliesenfläche: Breite × Höhe minus Türen/Fenster, die darin liegen.
export function wallTileGeometry(area, rooms, fixtures) {
  const room = rooms.find((r) => r.id === area.roomId)
  if (!room || !room.points[area.edge]) return null
  const w = wallInfo(room.points, area.edge)
  const from = Math.max(0, Math.min(area.from ?? 0, w.L))
  const to = Math.max(from, Math.min(area.to ?? w.L, w.L))
  const bottom = Math.max(0, area.bottom ?? 0)
  const top = Math.max(bottom, area.top ?? 120)
  const T = room.wallThickness ?? 12
  let openings = 0
  const cut = []
  for (const f of fixtures) {
    if (f.mount !== 'opening') continue
    const s = (f.x - w.p.x) * w.n.x + (f.z - w.p.z) * w.n.z
    const t = (f.x - w.p.x) * w.u.x + (f.z - w.p.z) * w.u.z
    if (s > 5 || s < -T - 5 || t < -5 || t > w.L + 5) continue
    const along = Math.max(0, Math.min(to, t + f.w / 2) - Math.max(from, t - f.w / 2))
    const vert = Math.max(0, Math.min(top, f.elev + f.h) - Math.max(bottom, f.elev))
    if (along * vert > 0) {
      openings += along * vert
      cut.push(f.name)
    }
  }
  return { room, wall: w, from, to, bottom, top, gross: (to - from) * (top - bottom), openings, net: Math.max(0, (to - from) * (top - bottom) - openings), cut }
}

export function tileAreaCm2(area, rooms, fixtures) {
  if (area.kind === 'floor') return polyArea(area.points)
  const g = wallTileGeometry(area, rooms, fixtures)
  return g ? g.net : 0
}

// Richtwerte (ca.) – je nach Produkt abweichend, bitte Herstellerangaben prüfen.
export function adhesiveKgPerM2(tile) {
  const edge = Math.max(tile.w, tile.h)
  if (edge <= 10) return 2.5
  if (edge <= 30) return 3.5
  if (edge <= 60) return 4.5
  return 5.5
}
// Fugenmörtel: (a + b) / (a · b) · Fugenbreite · Fugentiefe · 1,6 (alle Maße in mm) = kg/m²
export function groutKgPerM2(tile) {
  const a = tile.w * 10
  const b = tile.h * 10
  const c = tile.joint || 3
  const d = tile.thick || 8
  return ((a + b) / (a * b)) * c * d * 1.6
}

export function tileSummary(plan) {
  const { tileTypes, tileAreas, rooms, fixtures } = plan
  return tileTypes.map((t) => {
    const areas = tileAreas.filter((a) => a.tileTypeId === t.id)
    const net = areas.reduce((s, a) => s + tileAreaCm2(a, rooms, fixtures), 0) / 10000
    const withWaste = net * (1 + (t.waste ?? 10) / 100)
    const tileM2 = (t.w * t.h) / 10000
    const pieces = net > 0 ? Math.ceil(withWaste / tileM2 - 1e-9) : 0
    const packs = t.pack > 0 && net > 0 ? Math.ceil(withWaste / t.pack - 1e-9) : null
    const buyM2 = packs ? packs * t.pack : withWaste
    return {
      tile: t,
      count: areas.length,
      net,
      withWaste,
      pieces,
      packs,
      buyM2,
      cost: buyM2 * (t.price || 0),
      adhesive: Math.ceil(withWaste * adhesiveKgPerM2(t)),
      grout: Math.ceil(withWaste * groutKgPerM2(t) * 10) / 10,
    }
  })
}

// Estrich: Raumfläche × Stärke, Estrichzonen ersetzen die Stärke in ihrem Bereich.
export const SCREED_DENSITY = 2000 // kg/m³, Zementestrich ca.
export const SCREED_BAG = 40 // kg je Sack Fertigestrich

export function screedSummary(plan) {
  return plan.rooms.map((r) => {
    const roomArea = polyArea(r.points)
    const zones = plan.screedZones.filter((z) => z.roomId === r.id || (!z.roomId && roomAt(plan.rooms, z.points[0])?.id === r.id))
    let vol = roomArea * (r.screed || 0)
    for (const z of zones) {
      const a = polyArea(z.points)
      vol += a * ((z.thickness || 0) - (r.screed || 0))
    }
    const m3 = Math.max(0, vol) / 1e6
    const kg = m3 * SCREED_DENSITY
    return {
      room: r,
      areaM2: roomArea / 10000,
      zones,
      m3,
      kg,
      bags: Math.ceil(kg / SCREED_BAG - 1e-9),
      clearHeight: (r.height || 0) - (r.screed || 0) - (r.covering || 0),
    }
  })
}

