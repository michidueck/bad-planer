import { test } from 'node:test'
import assert from 'node:assert/strict'
import { polyArea, rectPoints, stretchWall, offsetPolygon, wallInfo, snapFixture, overlaps, rectCorners } from '../src/geometry.js'
import { tileSummary, wallTileGeometry, screedSummary, groutKgPerM2 } from '../src/calc.js'

const room = { id: 'r', name: 'Bad', points: rectPoints(0, 0, 200, 300), height: 250, wallThickness: 12, screed: 6, covering: 1.5 }

test('Fläche und Wand strecken', () => {
  assert.equal(polyArea(room.points), 60000)
  const p = stretchWall(room.points, 0, 250) // Wand A–B von 200 auf 250
  assert.deepEqual(p, rectPoints(0, 0, 250, 300))
  assert.equal(polyArea(p), 75000)
})

test('Wandaußenkontur liegt um die Wanddicke außen', () => {
  const o = offsetPolygon(room.points, 12)
  assert.deepEqual(o.map((v) => [Math.round(v.x), Math.round(v.z)]), [[-12, -12], [212, -12], [212, 312], [-12, 312]])
  // Normale zeigt in den Raum, unabhängig von der Zeichenrichtung
  assert.equal(wallInfo([...room.points].reverse(), 0).n.z, -1)
})

test('Wandfliesen ziehen Türen ab', () => {
  const door = { mount: 'opening', name: 'Tür', x: 100, z: -6, w: 80, d: 14, h: 200, elev: 0, rot: 0 }
  const g = wallTileGeometry({ kind: 'wall', roomId: 'r', edge: 0, from: 0, to: null, bottom: 0, top: 120 }, [room], [door])
  assert.equal(g.gross, 200 * 120)
  assert.equal(g.openings, 80 * 120)
  assert.equal(g.net, 120 * 120)
})

test('Fliesenbedarf: Fläche + Verschnitt, Stück und Pakete aufgerundet', () => {
  const plan = {
    rooms: [room],
    fixtures: [],
    tileTypes: [{ id: 't', name: 'F', w: 60, h: 60, joint: 3, thick: 10, price: 40, pack: 1.44, waste: 10 }],
    tileAreas: [{ id: 'a', kind: 'floor', points: room.points, tileTypeId: 't' }],
  }
  const [s] = tileSummary(plan)
  assert.equal(s.net, 6)
  assert.ok(Math.abs(s.withWaste - 6.6) < 1e-9)
  assert.equal(s.pieces, 19) // 6,6 / 0,36 = 18,33
  assert.equal(s.packs, 5) // 6,6 / 1,44 = 4,58
  assert.ok(Math.abs(groutKgPerM2({ w: 60, h: 60, joint: 3, thick: 10 }) - 0.16) < 0.001)
})

test('Estrichvolumen mit Zone', () => {
  const plan = { rooms: [room], screedZones: [{ id: 'z', roomId: 'r', points: rectPoints(0, 0, 100, 100), thickness: 10 }] }
  const [s] = screedSummary(plan)
  // 6 m² × 6 cm + 1 m² × (10 − 6) cm = 0,36 + 0,04 m³
  assert.ok(Math.abs(s.m3 - 0.4) < 1e-9)
  assert.equal(s.bags, 20) // 0,4 m³ × 2000 kg / 40 kg
})

test('Möbel rasten in der Ecke ein', () => {
  const f = { mount: 'floor', x: 30, z: 35, w: 50, d: 60, rot: 0 }
  const r = snapFixture(f, [room])
  assert.deepEqual([r.x, r.z], [25, 30])
  assert.ok(!overlaps(rectCorners(0, 0, 10, 10, 0), rectCorners(20, 0, 10, 10, 45)))
  assert.ok(overlaps(rectCorners(0, 0, 10, 10, 0), rectCorners(8, 0, 10, 10, 45)))
})
