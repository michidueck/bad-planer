// Alle Rechnungen in cm. Grundriss: x nach rechts, z nach unten (Draufsicht).
// Räume sind Polygone (lichte Innenmaße), Wände liegen außen um das Polygon herum.
// Objekte: Mittelpunkt (x, z), Breite w (entlang der Wand), Tiefe d, Drehung rot in Grad.
// Bei rot = 0 schaut die Vorderseite Richtung +z, die Rückseite liegt bei z - d/2.

export const DEG = Math.PI / 180

// ---------- Polygone ----------

export function signedArea(pts) {
  let a = 0
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i]
    const q = pts[(i + 1) % pts.length]
    a += p.x * q.z - q.x * p.z
  }
  return a / 2
}

export const polyArea = (pts) => Math.abs(signedArea(pts))

export function perimeter(pts) {
  let s = 0
  for (let i = 0; i < pts.length; i++) s += dist(pts[i], pts[(i + 1) % pts.length])
  return s
}

export function centroid(pts) {
  const a = signedArea(pts)
  if (Math.abs(a) < 1e-6) {
    const n = pts.length || 1
    return { x: pts.reduce((s, p) => s + p.x, 0) / n, z: pts.reduce((s, p) => s + p.z, 0) / n }
  }
  let cx = 0
  let cz = 0
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i]
    const q = pts[(i + 1) % pts.length]
    const f = p.x * q.z - q.x * p.z
    cx += (p.x + q.x) * f
    cz += (p.z + q.z) * f
  }
  return { x: cx / (6 * a), z: cz / (6 * a) }
}

// Punkt, der sicher im Polygon liegt (für Beschriftungen bei L-Formen usw.).
export function labelPoint(pts) {
  const c = centroid(pts)
  if (pointInPolygon(c, pts)) return c
  const b = bounds([pts])
  let best = c
  let bestD = -1
  const step = Math.max(5, Math.min(b.x1 - b.x0, b.z1 - b.z0) / 12)
  for (let x = b.x0 + step / 2; x < b.x1; x += step) {
    for (let z = b.z0 + step / 2; z < b.z1; z += step) {
      const p = { x, z }
      if (!pointInPolygon(p, pts)) continue
      const d = Math.min(...edges(pts).map(([a, q]) => distToSegment(p, a, q)))
      if (d > bestD) {
        bestD = d
        best = p
      }
    }
  }
  return best
}

export function pointInPolygon(p, pts) {
  let inside = false
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i]
    const b = pts[j]
    if (a.z > p.z !== b.z > p.z && p.x < ((b.x - a.x) * (p.z - a.z)) / (b.z - a.z) + a.x) inside = !inside
  }
  return inside
}

export const edges = (pts) => pts.map((p, i) => [p, pts[(i + 1) % pts.length]])

export function dist(a, b) {
  return Math.hypot(b.x - a.x, b.z - a.z)
}

export function distToSegment(p, a, b) {
  const L2 = (b.x - a.x) ** 2 + (b.z - a.z) ** 2
  if (L2 === 0) return dist(p, a)
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.z - a.z) * (b.z - a.z)) / L2))
  return dist(p, { x: a.x + t * (b.x - a.x), z: a.z + t * (b.z - a.z) })
}

export function bounds(polys) {
  let x0 = Infinity
  let z0 = Infinity
  let x1 = -Infinity
  let z1 = -Infinity
  for (const pts of polys)
    for (const p of pts) {
      x0 = Math.min(x0, p.x)
      z0 = Math.min(z0, p.z)
      x1 = Math.max(x1, p.x)
      z1 = Math.max(z1, p.z)
    }
  return { x0, z0, x1, z1 }
}

// Informationen zu einer Wand (Kante i): Startpunkt, Richtung u, Normale n zeigt in den Raum.
export function wallInfo(pts, i) {
  const p = pts[i]
  const q = pts[(i + 1) % pts.length]
  const L = dist(p, q) || 1
  const u = { x: (q.x - p.x) / L, z: (q.z - p.z) / L }
  const s = signedArea(pts) >= 0 ? 1 : -1
  const n = { x: -u.z * s, z: u.x * s }
  return { p, q, L, u, n }
}

// Außenkontur der Wände: jede Ecke um die Wanddicke t nach außen versetzt (Gehrung).
export function offsetPolygon(pts, t) {
  const N = pts.length
  const out = []
  for (let i = 0; i < N; i++) {
    const a = wallInfo(pts, (i - 1 + N) % N).n
    const b = wallInfo(pts, i).n
    const m1 = { x: -a.x, z: -a.z }
    const m2 = { x: -b.x, z: -b.z }
    const k = Math.max(0.15, 1 + m1.x * m2.x + m1.z * m2.z)
    out.push({ x: pts[i].x + (t * (m1.x + m2.x)) / k, z: pts[i].z + (t * (m1.z + m2.z)) / k })
  }
  return out
}

// "Ziehen" einer Wand auf eine neue Länge: alle Ecken jenseits des Wandendes werden mitverschoben.
export function stretchWall(pts, i, newLength) {
  const { p, q, L, u } = wallInfo(pts, i)
  const delta = newLength - L
  if (Math.abs(delta) < 0.01) return pts
  const limit = (q.x - p.x) * u.x + (q.z - p.z) * u.z - 0.01
  return pts.map((v) => {
    const proj = (v.x - p.x) * u.x + (v.z - p.z) * u.z
    return proj >= limit ? { x: round1(v.x + u.x * delta), z: round1(v.z + u.z * delta) } : v
  })
}

export const round1 = (v) => Math.round(v * 10) / 10

export function rectPoints(x0, z0, x1, z1) {
  const a = Math.min(x0, x1)
  const b = Math.max(x0, x1)
  const c = Math.min(z0, z1)
  const d = Math.max(z0, z1)
  return [
    { x: a, z: c },
    { x: b, z: c },
    { x: b, z: d },
    { x: a, z: d },
  ]
}

export const vertexName = (i) => (i < 26 ? String.fromCharCode(65 + i) : 'P' + (i + 1))
export const wallName = (pts, i) => `${vertexName(i)}–${vertexName((i + 1) % pts.length)}`

// ---------- Objekte (gedrehte Rechtecke) ----------

export function frontDir(rot) {
  return { x: Math.sin(rot * DEG), z: Math.cos(rot * DEG) }
}
export function sideDir(rot) {
  return { x: Math.cos(rot * DEG), z: -Math.sin(rot * DEG) }
}

export function rectCorners(cx, cz, w, d, rot) {
  const u = sideDir(rot)
  const f = frontDir(rot)
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([a, b]) => ({ x: cx + (u.x * a * w) / 2 + (f.x * b * d) / 2, z: cz + (u.z * a * w) / 2 + (f.z * b * d) / 2 }))
}

export const footprint = (f) => rectCorners(f.x, f.z, f.w, f.d, f.rot)

export function clearancePoly(f) {
  if (!f.clearance) return null
  const fr = frontDir(f.rot)
  const off = f.d / 2 + f.clearance.d / 2
  return rectCorners(f.x + fr.x * off, f.z + fr.z * off, f.clearance.w, f.clearance.d, f.rot)
}

// Überlappung konvexer Polygone (Trennachsensatz).
export function overlaps(A, B, eps = 0.5) {
  for (const poly of [A, B]) {
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i]
      const q = poly[(i + 1) % poly.length]
      const nx = -(q.z - p.z)
      const nz = q.x - p.x
      const len = Math.hypot(nx, nz) || 1
      const proj = (pts) => pts.map((v) => (v.x * nx + v.z * nz) / len)
      const a = proj(A)
      const b = proj(B)
      if (Math.max(...a) <= Math.min(...b) + eps || Math.max(...b) <= Math.min(...a) + eps) return false
    }
  }
  return true
}

export function roomAt(rooms, p) {
  // Kleinster Raum gewinnt (falls sich Räume überlagern)
  let best = null
  for (const r of rooms) if (pointInPolygon(p, r.points) && (!best || polyArea(r.points) < polyArea(best.points))) best = r
  return best
}

export const floorLevel = (room) => (room ? (room.screed || 0) + (room.covering || 0) : 0)

function insideAnyRoom(pts, rooms, eps = 1) {
  return pts.every((p) => rooms.some((r) => pointInPolygon(p, r.points) || r.points.some((_, i) => distToSegment(p, r.points[i], r.points[(i + 1) % r.points.length]) < eps)))
}

// ---------- Einrasten an Wänden ----------

function allWalls(rooms) {
  const out = []
  for (const r of rooms) for (let i = 0; i < r.points.length; i++) out.push({ room: r, i, ...wallInfo(r.points, i), T: r.wallThickness ?? 12 })
  return out
}

export const angleFor = (n) => Math.round((Math.atan2(n.x, n.z) / DEG) * 10) / 10

// Liefert {x, z, rot} – an Wände angelegt, falls nah genug.
export function snapFixture(f, rooms, threshold = 12) {
  const walls = allWalls(rooms)
  let { x, z, rot } = f
  if (f.mount === 'opening') {
    // Tür/Fenster: mittig in die Wand setzen
    let best = null
    for (const w of walls) {
      const s = (x - w.p.x) * w.n.x + (z - w.p.z) * w.n.z
      const t = (x - w.p.x) * w.u.x + (z - w.p.z) * w.u.z
      const d = Math.abs(s + w.T / 2)
      if (t < -10 || t > w.L + 10 || d > 40) continue
      if (!best || d < best.d) best = { w, d, t }
    }
    if (best) {
      const { w } = best
      const t = Math.min(Math.max(best.t, f.w / 2), Math.max(f.w / 2, w.L - f.w / 2))
      return { x: round1(w.p.x + w.u.x * t - (w.n.x * w.T) / 2), z: round1(w.p.z + w.u.z * t - (w.n.z * w.T) / 2), rot: angleFor(w.n), d: w.T + 2 }
    }
    return { x, z, rot }
  }
  if (f.mount === 'wall') {
    // Spiegel, Heizkörper, Hängeschrank: zur nächsten Wand drehen, Rücken an die Wand
    let best = null
    for (const w of walls) {
      const s = (x - w.p.x) * w.n.x + (z - w.p.z) * w.n.z
      const t = (x - w.p.x) * w.u.x + (z - w.p.z) * w.u.z
      if (t < 0 || t > w.L || s < -5 || s > 40) continue
      const d = Math.abs(s - f.d / 2)
      if (!best || d < best.d) best = { w, d, t }
    }
    if (best) {
      const { w } = best
      const t = Math.min(Math.max(best.t, f.w / 2), Math.max(f.w / 2, w.L - f.w / 2))
      return { x: round1(w.p.x + w.u.x * t + (w.n.x * f.d) / 2), z: round1(w.p.z + w.u.z * t + (w.n.z * f.d) / 2), rot: angleFor(w.n) }
    }
  }
  // Bodenobjekte: Drehung bleibt, bündig an bis zu zwei Wände schieben (Ecken)
  const used = []
  const cand = []
  for (const w of walls) {
    const corners = rectCorners(x, z, f.w, f.d, rot)
    const ss = corners.map((c) => (c.x - w.p.x) * w.n.x + (c.z - w.p.z) * w.n.z)
    const ts = corners.map((c) => (c.x - w.p.x) * w.u.x + (c.z - w.p.z) * w.u.z)
    if (Math.max(...ts) < 1 || Math.min(...ts) > w.L - 1) continue
    const minS = Math.min(...ss)
    if (Math.abs(minS) < threshold && Math.max(...ss) > 0) cand.push({ w, minS })
  }
  cand.sort((a, b) => Math.abs(a.minS) - Math.abs(b.minS))
  for (const c of cand) {
    if (used.some((n) => Math.abs(n.x * c.w.n.x + n.z * c.w.n.z) > 0.5)) continue
    // nach vorheriger Verschiebung neu messen
    const corners = rectCorners(x, z, f.w, f.d, rot)
    const minS = Math.min(...corners.map((p) => (p.x - c.w.p.x) * c.w.n.x + (p.z - c.w.p.z) * c.w.n.z))
    x -= c.w.n.x * minS
    z -= c.w.n.z * minS
    used.push(c.w.n)
    if (used.length >= 2) break
  }
  return { x: round1(x), z: round1(z), rot }
}

// Anschlüsse an der Wand: auf die nächste Wandoberfläche setzen.
export function snapConnection(c, rooms, mount) {
  if (mount !== 'wall') return { x: c.x, z: c.z, rot: c.rot }
  let best = null
  for (const w of allWalls(rooms)) {
    const t = (c.x - w.p.x) * w.u.x + (c.z - w.p.z) * w.u.z
    if (t < 0 || t > w.L) continue
    const s = (c.x - w.p.x) * w.n.x + (c.z - w.p.z) * w.n.z
    if (s < -w.T - 10) continue
    const d = Math.abs(s)
    if (!best || d < best.d) best = { w, t, d }
  }
  if (!best) return { x: c.x, z: c.z, rot: c.rot }
  const { w, t } = best
  return { x: round1(w.p.x + w.u.x * t + w.n.x * 0.5), z: round1(w.p.z + w.u.z * t + w.n.z * 0.5), rot: angleFor(w.n) }
}

// Auf welcher Wand sitzt ein Punkt? (für Bemaßung von Anschlüssen / Öffnungen)
export function locateOnWall(p, rooms, maxDist = 30) {
  let best = null
  for (const w of allWalls(rooms)) {
    const t = (p.x - w.p.x) * w.u.x + (p.z - w.p.z) * w.u.z
    if (t < -1 || t > w.L + 1) continue
    const s = (p.x - w.p.x) * w.n.x + (p.z - w.p.z) * w.n.z
    if (s < -w.T - 5 || s > maxDist) continue
    const d = Math.abs(s)
    if (!best || d < best.d) best = { room: w.room, i: w.i, t, d, L: w.L }
  }
  return best
}

// ---------- Prüfung ----------

const PAIR_OK = new Set(['sink+vanity', 'doublesink+vanity'])

export function checkPlan(fixtures, rooms) {
  const issues = []
  if (!rooms.length) return issues
  const floorItems = fixtures.filter((f) => f.mount === 'floor' && f.type !== 'rug')
  for (const f of fixtures) {
    if (f.mount === 'opening') continue
    if (!insideAnyRoom(footprint(f), rooms)) issues.push({ level: 'error', text: `${f.name} ragt aus dem Raum.`, ids: [f.id] })
  }
  for (let i = 0; i < floorItems.length; i++) {
    for (let j = i + 1; j < floorItems.length; j++) {
      const a = floorItems[i]
      const b = floorItems[j]
      if (PAIR_OK.has([a.type, b.type].sort().join('+'))) continue
      if (overlaps(footprint(a), footprint(b))) issues.push({ level: 'error', text: `${a.name} und ${b.name} überschneiden sich.`, ids: [a.id, b.id] })
    }
  }
  const basins = ['vanity', 'sink', 'doublesink']
  for (const f of fixtures) {
    const c = clearancePoly(f)
    if (!c) continue
    if (!insideAnyRoom(c, rooms)) {
      issues.push({ level: 'warn', text: `Bewegungsfläche vor ${f.name} (${f.clearance.w}×${f.clearance.d} cm) passt nicht in den Raum.`, ids: [f.id] })
      continue
    }
    for (const o of floorItems) {
      if (o.id === f.id) continue
      if (basins.includes(o.type) && basins.includes(f.type)) continue
      if (overlaps(c, footprint(o))) issues.push({ level: 'warn', text: `${o.name} steht in der Bewegungsfläche vor ${f.name}.`, ids: [f.id, o.id] })
    }
  }
  return issues
}
