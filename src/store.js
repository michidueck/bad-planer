import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { byKey, connByType } from './catalog'
import { footprint, overlaps, pointInPolygon, wallInfo, snapFixture, snapConnection, stretchWall, rectPoints, centroid, roomAt, angleFor, round1 } from './geometry'

export const uid = () => Math.random().toString(36).slice(2, 10)

export const COLL = { room: 'rooms', fixture: 'fixtures', conn: 'connections', tile: 'tileAreas', screed: 'screedZones' }

export const defaultTileTypes = () => [
  { id: 'tile-floor', name: 'Bodenfliese 60×60', w: 60, h: 60, joint: 3, thick: 10, color: '#c8c2b8', grout: '#9b958c', price: 45, pack: 1.44, waste: 10 },
  { id: 'tile-wall', name: 'Wandfliese 30×60', w: 60, h: 30, joint: 2, thick: 8, color: '#f3f1ec', grout: '#d2cec6', price: 35, pack: 1.44, waste: 10 },
]

export function makeRoom(points, extra = {}) {
  return { id: uid(), name: 'Raum', points, height: 250, wallThickness: 12, screed: 6.5, covering: 1.5, wallColor: '#f6f4ef', floorColor: '#e4ded4', locked: false, ...extra }
}

export function makeFixture(key, extra = {}) {
  const c = byKey[key]
  return {
    id: uid(),
    key,
    type: c.type,
    name: c.name,
    w: c.w,
    d: c.d,
    h: c.h,
    elev: c.elev,
    price: c.price,
    color: c.color,
    clearance: c.clearance ? { ...c.clearance } : null,
    mount: c.mount,
    x: 0,
    z: 0,
    rot: 0,
    locked: false,
    ...extra,
  }
}

export function makeConnection(type, extra = {}) {
  const c = connByType[type]
  return { id: uid(), type, name: c.name, y: c.h, x: 0, z: 0, rot: 0, note: '', locked: false, ...extra }
}

function examplePlan() {
  const bad = makeRoom(rectPoints(0, 0, 220, 300), { name: 'Bad' })
  const flur = makeRoom(
    [
      { x: 232, z: 0 },
      { x: 400, z: 0 },
      { x: 400, z: 300 },
      { x: 312, z: 300 },
      { x: 312, z: 140 },
      { x: 232, z: 140 },
    ],
    { name: 'Flur' },
  )
  const rooms = [bad, flur]
  const place = (key, x, z, rot) => {
    const f = makeFixture(key, { x, z, rot })
    return { ...f, ...snapFixture(f, rooms) }
  }
  const fixtures = [
    place('Bad:WC (wandhängend)', 40, 27.5, 0),
    place('Bad:Waschtisch', 140, 24, 0),
    place('Bad:Unterschrank', 140, 22.5, 0),
    place('Bad:Badewanne', 85, 262.5, 180),
    place('Bauteile:Tür', 226, 200, 270),
    place('Bauteile:Fenster', 110, -6, 0),
    place('Wohnen:Regal', 356, 20, 0),
  ]
  fixtures[0].locked = true
  const conn = (type, x, z, extra) => {
    const c = makeConnection(type, { x, z, ...extra })
    return { ...c, ...snapConnection(c, rooms, connByType[type].mount) }
  }
  const connections = [
    conn('aw100', 40, 1),
    conn('kw', 30, 1, { y: 20 }),
    conn('kw', 130, 1),
    conn('ww', 150, 1),
    conn('aw', 140, 1),
    conn('socket', 219, 120, { y: 110 }),
    conn('light_ceil', 110, 150),
  ]
  const tileAreas = [
    { id: uid(), name: 'Boden Bad', kind: 'floor', roomId: bad.id, points: bad.points.map((p) => ({ ...p })), tileTypeId: 'tile-floor', locked: false },
    ...bad.points.map((_, i) => ({ id: uid(), name: `Wand ${'ABCD'[i]}–${'ABCD'[(i + 1) % 4]}`, kind: 'wall', roomId: bad.id, edge: i, from: 0, to: null, bottom: 0, top: 120, tileTypeId: 'tile-wall', locked: false })),
  ]
  const screedZones = [{ id: uid(), name: 'Gefälle-Estrich Wanne', roomId: bad.id, points: rectPoints(0, 220, 170, 300), thickness: 8, locked: false }]
  return { rooms, fixtures, connections, tileTypes: defaultTileTypes(), tileAreas, screedZones, labor: 0, screedPrice: 30 }
}

export function emptyPlan() {
  return { rooms: [], fixtures: [], connections: [], tileTypes: defaultTileTypes(), tileAreas: [], screedZones: [], labor: 0, screedPrice: 30 }
}

const initial = (example = true) => {
  const v0 = { id: uid(), name: 'Bestand', ...(example ? examplePlan() : emptyPlan()) }
  return { variants: [v0], activeVariant: v0.id }
}

// Freien Platz an einer Wand des Raums suchen (Rücken an der Wand, Blick in den Raum).
function findFreeSpot(f, plan, room) {
  if (!room) return { x: 100, z: 100, rot: 0 }
  const others = plan.fixtures.filter((o) => o.mount === 'floor')
  const pts = room.points
  for (let i = 0; i < pts.length; i++) {
    const w = wallInfo(pts, i)
    const rot = angleFor(w.n)
    const off = f.mount === 'opening' ? -(room.wallThickness ?? 12) / 2 : f.d / 2
    for (let t = f.w / 2; t <= w.L - f.w / 2; t += 5) {
      const pos = { x: round1(w.p.x + w.u.x * t + w.n.x * off), z: round1(w.p.z + w.u.z * t + w.n.z * off), rot }
      if (f.mount !== 'floor') return pos
      const fp = footprint({ ...f, ...pos })
      const inside = fp.every((c) => pointInPolygon(c, pts) || isOnBoundary(c, pts))
      if (inside && !others.some((o) => overlaps(fp, footprint(o)))) return pos
    }
  }
  const c = centroid(pts)
  return { x: round1(c.x), z: round1(c.z), rot: 0 }
}

function isOnBoundary(p, pts) {
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]
    const b = pts[(i + 1) % pts.length]
    const L = Math.hypot(b.x - a.x, b.z - a.z)
    const cross = Math.abs((b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x)) / (L || 1)
    const t = ((p.x - a.x) * (b.x - a.x) + (p.z - a.z) * (b.z - a.z)) / (L * L || 1)
    if (cross < 1 && t >= -0.01 && t <= 1.01) return true
  }
  return false
}

const HISTORY = 80

export const useStore = create(
  persist(
    (set, get) => {
      const plan = () => {
        const s = get()
        return s.variants.find((v) => v.id === s.activeVariant) ?? s.variants[0]
      }
      // Ändert den aktiven Plan. history=false für Zwischenschritte beim Ziehen.
      const updatePlan = (fn, history = true) =>
        set((s) => {
          const variants = s.variants.map((v) => (v.id === s.activeVariant ? fn(v) : v))
          return history ? { variants, past: [...s.past.slice(-HISTORY), s.variants], future: [] } : { variants }
        })
      const mapColl = (kind, id, fn, history = true) =>
        updatePlan((v) => ({ ...v, [COLL[kind]]: v[COLL[kind]].map((it) => (it.id === id ? fn(it) : it)) }), history)
      const findItem = (kind, id) => plan()[COLL[kind]]?.find((i) => i.id === id)

      return {
        ...initial(),
        past: [],
        future: [],
        selected: null, // { kind, id }
        dragging: false,
        view: 'split', // '2d' | '3d' | 'split'
        tool: 'select', // select | room | tile | screed
        shape: 'rect', // rect | poly
        snap: 5,
        wallMode: 'auto', // auto | full | low
        showClearance: true,
        showLabels: true,
        showDims: true,

        plan,
        setView: (view) => set({ view }),
        setTool: (tool) => set({ tool, selected: tool === 'select' ? get().selected : null }),
        setShape: (shape) => set({ shape }),
        setSnap: (snap) => set({ snap }),
        setWallMode: (wallMode) => set({ wallMode }),
        toggle: (key) => set((s) => ({ [key]: !s[key] })),
        select: (sel) => set({ selected: sel }),
        setDragging: (dragging) => set({ dragging }),

        // ---- Verlauf ----
        beginChange: () => set((s) => ({ past: [...s.past.slice(-HISTORY), s.variants], future: [] })),
        undo: () =>
          set((s) => {
            if (!s.past.length) return {}
            const variants = s.past[s.past.length - 1]
            return { variants, past: s.past.slice(0, -1), future: [s.variants, ...s.future], activeVariant: variants.some((v) => v.id === s.activeVariant) ? s.activeVariant : variants[0].id }
          }),
        redo: () =>
          set((s) => {
            if (!s.future.length) return {}
            const variants = s.future[0]
            return { variants, future: s.future.slice(1), past: [...s.past, s.variants], activeVariant: variants.some((v) => v.id === s.activeVariant) ? s.activeVariant : variants[0].id }
          }),

        // ---- allgemein ----
        updateItem: (kind, id, patch, history = true) => mapColl(kind, id, (it) => ({ ...it, ...patch }), history),
        setPoints: (kind, id, points, history = true) => {
          const it = findItem(kind, id)
          if (!it || it.locked) return
          mapColl(kind, id, (x) => ({ ...x, points }), history)
        },
        removeItem: (kind, id) => {
          const it = findItem(kind, id)
          if (!it || it.locked) return false
          updatePlan((v) => {
            const nv = { ...v, [COLL[kind]]: v[COLL[kind]].filter((i) => i.id !== id) }
            if (kind === 'room') {
              nv.tileAreas = v.tileAreas.filter((a) => a.roomId !== id)
              nv.screedZones = v.screedZones.filter((z) => z.roomId !== id)
            }
            return nv
          })
          set({ selected: null })
          return true
        },
        duplicateItem: (kind, id) => {
          const it = findItem(kind, id)
          if (!it) return
          const off = (p) => ({ x: p.x + 30, z: p.z + 30 })
          const copy = { ...structuredClone(it), id: uid(), locked: false }
          if (copy.points) copy.points = copy.points.map(off)
          if ('x' in copy) Object.assign(copy, off(copy))
          if (kind === 'room') copy.name = it.name + ' (Kopie)'
          updatePlan((v) => ({ ...v, [COLL[kind]]: [...v[COLL[kind]], copy] }))
          set({ selected: { kind, id: copy.id } })
        },
        // Verschiebt ein Element (Raum inkl. Inhalt, Fläche, Objekt) um dx/dz.
        translateItem: (kind, id, dx, dz, history = true) => {
          const it = findItem(kind, id)
          if (!it || it.locked) return
          const mv = (p) => ({ ...p, x: round1(p.x + dx), z: round1(p.z + dz) })
          updatePlan((v) => {
            if (kind !== 'room') return { ...v, [COLL[kind]]: v[COLL[kind]].map((i) => (i.id === id ? (i.points ? { ...i, points: i.points.map(mv) } : mv(i)) : i)) }
            // Raum: Inhalt (Flächen, Zonen, Objekte, Anschlüsse) wandert mit
            const inRoom = (o) => pointInPolygon(o, it.points) || roomAt(v.rooms, o)?.id === id
            return {
              ...v,
              rooms: v.rooms.map((r) => (r.id === id ? { ...r, points: r.points.map(mv) } : r)),
              tileAreas: v.tileAreas.map((a) => (a.roomId === id && a.points ? { ...a, points: a.points.map(mv) } : a)),
              screedZones: v.screedZones.map((z) => (z.roomId === id ? { ...z, points: z.points.map(mv) } : z)),
              fixtures: v.fixtures.map((f) => (!f.locked && inRoom(f) ? mv(f) : f)),
              connections: v.connections.map((c) => (!c.locked && inRoom(c) ? mv(c) : c)),
            }
          }, history)
        },
        lockAll: (locked) =>
          updatePlan((v) => ({
            ...v,
            ...Object.fromEntries(Object.values(COLL).map((k) => [k, v[k].map((i) => ({ ...i, locked }))])),
          })),

        // ---- Räume ----
        addRoom: (points, extra) => {
          const r = makeRoom(points, { name: `Raum ${plan().rooms.length + 1}`, ...extra })
          updatePlan((v) => ({ ...v, rooms: [...v.rooms, r] }))
          set({ selected: { kind: 'room', id: r.id }, tool: 'select' })
          return r
        },
        setWallLength: (roomId, i, L) => {
          const r = findItem('room', roomId)
          if (!r || r.locked || L < 1) return
          mapColl('room', roomId, (x) => ({ ...x, points: stretchWall(x.points, i, L) }))
        },
        insertVertex: (roomId, i, p) => {
          const r = findItem('room', roomId)
          if (!r || r.locked) return
          mapColl('room', roomId, (x) => ({ ...x, points: [...x.points.slice(0, i + 1), p, ...x.points.slice(i + 1)] }))
          // Wand-Fliesenflächen hinter der neuen Ecke verschieben sich um eins
          updatePlan((v) => ({ ...v, tileAreas: v.tileAreas.map((a) => (a.kind === 'wall' && a.roomId === roomId && a.edge > i ? { ...a, edge: a.edge + 1 } : a)) }), false)
        },
        removeVertex: (kind, id, i) => {
          const r = findItem(kind, id)
          if (!r || r.locked || r.points.length <= 3) return
          mapColl(kind, id, (x) => ({ ...x, points: x.points.filter((_, k) => k !== i) }))
          if (kind === 'room')
            updatePlan((v) => ({ ...v, tileAreas: v.tileAreas.filter((a) => !(a.kind === 'wall' && a.roomId === id && a.edge === i)).map((a) => (a.kind === 'wall' && a.roomId === id && a.edge > i ? { ...a, edge: a.edge - 1 } : a)) }), false)
        },

        // ---- Möbel / Objekte ----
        addFixture: (key) => {
          const p = plan()
          const sel = get().selected
          const room = (sel?.kind === 'room' && p.rooms.find((r) => r.id === sel.id)) || p.rooms[p.rooms.length - 1]
          const f0 = makeFixture(key)
          const f = { ...f0, ...findFreeSpot(f0, p, room) }
          if (f.mount === 'opening') Object.assign(f, snapFixture(f, p.rooms))
          updatePlan((v) => ({ ...v, fixtures: [...v.fixtures, f] }))
          set({ selected: { kind: 'fixture', id: f.id } })
        },
        moveFixture: (id, x, z, history = false) => {
          const f = findItem('fixture', id)
          if (!f || f.locked) return
          const step = get().snap || 1
          const nf = { ...f, x: Math.round(x / step) * step, z: Math.round(z / step) * step }
          mapColl('fixture', id, () => ({ ...nf, ...snapFixture(nf, plan().rooms) }), history)
        },
        updateFixture: (id, patch) => {
          const f = findItem('fixture', id)
          if (!f) return
          const geo = ['x', 'z', 'w', 'd', 'rot'].some((k) => k in patch)
          if (f.locked && geo) return
          const nf = { ...f, ...patch }
          // Bei Maß-/Drehungsänderung neu an die Wand anlegen; direkt eingegebene Koordinaten bleiben exakt.
          const typedPos = 'x' in patch || 'z' in patch
          mapColl('fixture', id, () => (geo && !typedPos ? { ...nf, ...snapFixture(nf, plan().rooms) } : nf))
        },
        rotateFixture: (id, deg = 90) => {
          const f = findItem('fixture', id)
          if (!f || f.locked) return
          const nf = { ...f, rot: (((f.rot + deg) % 360) + 360) % 360 }
          mapColl('fixture', id, () => (f.mount === 'floor' ? { ...nf, ...snapFixture(nf, plan().rooms) } : nf))
        },

        // ---- Anschlüsse ----
        addConnection: (type) => {
          const p = plan()
          const sel = get().selected
          const room = (sel?.kind === 'room' && p.rooms.find((r) => r.id === sel.id)) || p.rooms[p.rooms.length - 1]
          const def = connByType[type]
          let pos = { x: 50, z: 50, rot: 0 }
          if (room) {
            const c = centroid(room.points)
            pos = { x: round1(c.x), z: round1(c.z), rot: 0 }
            if (def.mount === 'wall') {
              const w = wallInfo(room.points, 0)
              const n = p.connections.filter((k) => k.type === type).length
              const t = Math.min(w.L - 10, 20 + n * 15)
              pos = { x: w.p.x + w.u.x * t, z: w.p.z + w.u.z * t, rot: 0 }
            }
          }
          const c = makeConnection(type, pos)
          Object.assign(c, snapConnection(c, p.rooms, def.mount))
          updatePlan((v) => ({ ...v, connections: [...v.connections, c] }))
          set({ selected: { kind: 'conn', id: c.id } })
        },
        moveConnection: (id, x, z, history = false) => {
          const c = findItem('conn', id)
          if (!c || c.locked) return
          const step = get().snap || 1
          const nc = { ...c, x: Math.round(x / step) * step, z: Math.round(z / step) * step }
          mapColl('conn', id, () => ({ ...nc, ...snapConnection(nc, plan().rooms, connByType[c.type].mount) }), history)
        },

        // ---- Fliesen ----
        addTileType: () => {
          const t = { id: uid(), name: 'Neue Fliese 30×30', w: 30, h: 30, joint: 3, thick: 8, color: '#d9d4ca', grout: '#a8a29a', price: 30, pack: 1, waste: 10 }
          updatePlan((v) => ({ ...v, tileTypes: [...v.tileTypes, t] }))
          return t.id
        },
        updateTileType: (id, patch) => updatePlan((v) => ({ ...v, tileTypes: v.tileTypes.map((t) => (t.id === id ? { ...t, ...patch } : t)) })),
        removeTileType: (id) =>
          updatePlan((v) => {
            if (v.tileTypes.length <= 1) return v
            const rest = v.tileTypes.filter((t) => t.id !== id)
            return { ...v, tileTypes: rest, tileAreas: v.tileAreas.map((a) => (a.tileTypeId === id ? { ...a, tileTypeId: rest[0].id } : a)) }
          }),
        currentTileType: null,
        setCurrentTileType: (id) => set({ currentTileType: id }),
        addTileArea: (area) => {
          const p = plan()
          const tileTypeId = area.tileTypeId ?? (p.tileTypes.some((t) => t.id === get().currentTileType) ? get().currentTileType : p.tileTypes[0]?.id)
          const a = { id: uid(), locked: false, ...area, tileTypeId: area.tileTypeId ?? tileTypeId }
          if (!a.name) a.name = a.kind === 'floor' ? `Bodenfläche ${p.tileAreas.filter((x) => x.kind === 'floor').length + 1}` : 'Wandfläche'
          updatePlan((v) => ({ ...v, tileAreas: [...v.tileAreas, a] }))
          set({ selected: { kind: 'tile', id: a.id }, tool: 'select' })
          return a
        },
        tileRoomFloor: (roomId, tileTypeId) => {
          const r = findItem('room', roomId)
          if (!r) return
          get().addTileArea({ kind: 'floor', roomId, name: `Boden ${r.name}`, points: r.points.map((p) => ({ ...p })), tileTypeId })
        },
        tileRoomWalls: (roomId, top, tileTypeId) => {
          const r = findItem('room', roomId)
          if (!r) return
          const p = plan()
          const tt = tileTypeId ?? p.tileTypes.find((t) => t.id === get().currentTileType)?.id ?? p.tileTypes[p.tileTypes.length > 1 ? 1 : 0].id
          const names = r.points.map((_, i) => String.fromCharCode(65 + i))
          const areas = r.points.map((_, i) => ({ id: uid(), name: `${r.name} Wand ${names[i]}–${names[(i + 1) % names.length]}`, kind: 'wall', roomId, edge: i, from: 0, to: null, bottom: 0, top, tileTypeId: tt, locked: false }))
          updatePlan((v) => ({ ...v, tileAreas: [...v.tileAreas, ...areas] }))
        },

        // ---- Estrich ----
        addScreedZone: (points) => {
          const p = plan()
          const room = roomAt(p.rooms, centroid(points))
          const z = { id: uid(), name: `Estrichzone ${p.screedZones.length + 1}`, roomId: room?.id ?? null, points, thickness: Math.round(((room?.screed ?? 6) + 2) * 10) / 10, locked: false }
          updatePlan((v) => ({ ...v, screedZones: [...v.screedZones, z] }))
          set({ selected: { kind: 'screed', id: z.id }, tool: 'select' })
        },
        setPlanValue: (key, value) => updatePlan((v) => ({ ...v, [key]: value })),

        // ---- Varianten ----
        setActiveVariant: (id) => set({ activeVariant: id, selected: null }),
        duplicateVariant: () => {
          const s = get()
          const cur = plan()
          const nv = { ...structuredClone(cur), id: uid(), name: s.variants.length === 1 ? 'Neu' : `Variante ${s.variants.length + 1}` }
          set({ variants: [...s.variants, nv], activeVariant: nv.id, selected: null, past: [...s.past, s.variants], future: [] })
        },
        renameVariant: (id, name) => set((s) => ({ variants: s.variants.map((v) => (v.id === id ? { ...v, name } : v)) })),
        removeVariant: (id) =>
          set((s) => {
            if (s.variants.length <= 1) return {}
            const variants = s.variants.filter((v) => v.id !== id)
            return { variants, activeVariant: s.activeVariant === id ? variants[0].id : s.activeVariant, selected: null, past: [...s.past, s.variants], future: [] }
          }),

        exportProject: () => {
          const { variants, activeVariant } = get()
          return { app: 'raum-planer', version: 1, variants, activeVariant }
        },
        importProject: (data) => {
          if (data?.app !== 'raum-planer') throw new Error('Keine Raum-Planer-Datei')
          set({ variants: data.variants, activeVariant: data.activeVariant ?? data.variants[0].id, selected: null, past: [...get().past, get().variants], future: [] })
        },
        resetProject: (example = false) => set((s) => ({ ...initial(example), selected: null, past: [...s.past, s.variants], future: [], tool: example ? 'select' : 'room' })),
      }
    },
    {
      name: 'raum-planer-v1',
      partialize: (s) => ({
        variants: s.variants,
        activeVariant: s.activeVariant,
        showClearance: s.showClearance,
        showLabels: s.showLabels,
        showDims: s.showDims,
        view: s.view,
        snap: s.snap,
        wallMode: s.wallMode,
      }),
    },
  ),
)

export const useActivePlan = () => useStore((s) => s.variants.find((v) => v.id === s.activeVariant) ?? s.variants[0])
