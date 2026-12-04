import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import { byType } from './catalog'
import { footprint, snapToWalls, overlaps, inside, clampIntoRoom } from './geometry'

const uid = () => Math.random().toString(36).slice(2, 10)

export const defaultMaterials = () => ({
  floor: { color: '#c8c2b8', grout: '#9b958c', size: 60, price: 60 },
  wall: { color: '#f3f1ec', grout: '#d2cec6', size: 30, height: 120, price: 55 },
  paint: { color: '#faf8f4' },
  labor: 0,
})

const exampleFixtures = () => [
  makeFixture('wc', { x: 40, z: 27.5, rot: 0 }),
  makeFixture('sink', { x: 140, z: 24, rot: 0 }),
  makeFixture('bathtub', { x: 85, z: 262.5, rot: 2 }),
  makeFixture('door', { x: 218, z: 160, rot: 3 }),
]

export function makeFixture(type, extra = {}) {
  const c = byType[type]
  return {
    id: uid(),
    type,
    name: c.name,
    w: c.w,
    d: c.d,
    h: c.h,
    elev: c.elev,
    price: c.price,
    color: c.color,
    clearance: c.clearance ? { ...c.clearance } : null,
    mount: c.mount,
    x: 60,
    z: c.d / 2,
    rot: 0,
    ...extra,
  }
}

// Sucht einen freien Platz an einer Wand (rückseitig an der Wand, Blick in den Raum).
function findFreeSpot(type, fixtures, room) {
  const c = byType[type]
  const others = fixtures.filter((o) => (c.mount === 'floor' ? o.mount === 'floor' : true))
  for (const rot of [0, 3, 2, 1]) {
    const along = rot % 2 === 0 ? room.width : room.length
    for (let t = c.w / 2; t <= along - c.w / 2; t += 5) {
      const pos =
        rot === 0 ? { x: t, z: c.d / 2 } : rot === 2 ? { x: t, z: room.length - c.d / 2 } : rot === 1 ? { x: c.d / 2, z: t } : { x: room.width - c.d / 2, z: t }
      const f = { ...c, ...pos, rot }
      const fp = footprint(f)
      if (inside(fp, room) && !others.some((o) => overlaps(fp, footprint(o)))) return { ...pos, rot }
    }
  }
  return { x: room.width / 2, z: room.length / 2, rot: 0 }
}

const initial = () => {
  const v0 = { id: uid(), name: 'Bestand', fixtures: exampleFixtures(), materials: defaultMaterials() }
  return {
    room: { width: 220, length: 300, height: 250 },
    images: [],
    underlay: { imageId: null, widthCm: 220, opacity: 0.6, x: 0, z: 0 },
    wallPhotos: { n: null, e: null, s: null, w: null },
    variants: [v0],
    activeVariant: v0.id,
    showClearance: true,
    showLabels: true,
    autoDetect: true,
  }
}

// localStorage kann bei großen Fotos voll laufen – dann nur warnen statt abstürzen.
const safeStorage = createJSONStorage(() => ({
  getItem: (k) => localStorage.getItem(k),
  setItem: (k, v) => {
    try {
      localStorage.setItem(k, v)
    } catch (e) {
      console.warn('Autospeichern fehlgeschlagen (Speicher voll?). Bitte als Datei exportieren.', e)
    }
  },
  removeItem: (k) => localStorage.removeItem(k),
}))

export const useStore = create(
  persist(
    (set, get) => {
      const updateVariant = (fn) =>
        set((s) => ({ variants: s.variants.map((v) => (v.id === s.activeVariant ? fn(v) : v)) }))

      return {
        ...initial(),
        selectedId: null,
        dragging: false,
        view: '3d',

        setRoom: (patch) => set((s) => ({ room: { ...s.room, ...patch } })),
        setView: (view) => set({ view }),
        toggle: (key) => set((s) => ({ [key]: !s[key] })),
        select: (id) => set({ selectedId: id }),
        setDragging: (dragging) => set({ dragging }),

        ai: { state: 'idle', text: '' },
        setAi: (ai) => set({ ai }),
        addImage: (img) => {
          const ni = { id: uid(), ...img }
          set((s) => ({ images: [...s.images, ni] }))
          return ni
        },
        // Ergebnis der Bilderkennung als neue Variante übernehmen (die bisherige bleibt erhalten).
        applyDetected: (r) => {
          const s = get()
          const cur = s.variants.find((v) => v.id === s.activeVariant)
          const fixtures = r.fixtures.map((d) => {
            const extra = { x: d.x, z: d.z, rot: d.rot }
            if (d.w) extra.w = d.w
            if (d.d) extra.d = d.d
            return clampIntoRoom(makeFixture(d.type, extra), r.room)
          })
          const nv = {
            id: uid(),
            name: 'Aus Bildern',
            fixtures,
            materials: cur ? structuredClone(cur.materials) : defaultMaterials(),
          }
          set({
            room: r.room,
            variants: [...s.variants.filter((v) => v.name !== 'Aus Bildern'), nv],
            activeVariant: nv.id,
            selectedId: null,
            underlay: r.floorplanImageId ? { ...s.underlay, imageId: r.floorplanImageId, widthCm: r.room.width, x: 0, z: 0 } : s.underlay,
          })
        },
        removeImage: (id) =>
          set((s) => ({
            images: s.images.filter((i) => i.id !== id),
            underlay: s.underlay.imageId === id ? { ...s.underlay, imageId: null } : s.underlay,
            wallPhotos: Object.fromEntries(Object.entries(s.wallPhotos).map(([k, v]) => [k, v === id ? null : v])),
          })),
        setUnderlay: (patch) => set((s) => ({ underlay: { ...s.underlay, ...patch } })),
        setWallPhoto: (wall, imageId) => set((s) => ({ wallPhotos: { ...s.wallPhotos, [wall]: imageId } })),

        addFixture: (type) => {
          const { room } = get()
          const f = makeFixture(type, findFreeSpot(type, get().fixtures(), room))
          updateVariant((v) => ({ ...v, fixtures: [...v.fixtures, f] }))
          set({ selectedId: f.id })
        },
        updateFixture: (id, patch) =>
          updateVariant((v) => ({ ...v, fixtures: v.fixtures.map((f) => (f.id === id ? { ...f, ...patch } : f)) })),
        moveFixture: (id, x, z) => {
          const { room } = get()
          updateVariant((v) => ({
            ...v,
            fixtures: v.fixtures.map((f) => {
              if (f.id !== id) return f
              const snapped = Math.round
              let nf = { ...f, x: snapped(x / 5) * 5, z: snapped(z / 5) * 5 }
              nf = { ...nf, ...snapToWalls(nf, room) }
              return clampIntoRoom(nf, room)
            }),
          }))
        },
        rotateFixture: (id) => {
          const f = get().fixtures().find((f) => f.id === id)
          if (!f) return
          get().updateFixture(id, { rot: (f.rot + 1) % 4 })
          get().moveFixture(id, f.x, f.z)
        },
        duplicateFixture: (id) => {
          const f = get().fixtures().find((f) => f.id === id)
          if (!f) return
          const nf = { ...f, id: uid(), x: f.x + 20, z: f.z + 20 }
          updateVariant((v) => ({ ...v, fixtures: [...v.fixtures, nf] }))
          set({ selectedId: nf.id })
        },
        removeFixture: (id) => {
          updateVariant((v) => ({ ...v, fixtures: v.fixtures.filter((f) => f.id !== id) }))
          set({ selectedId: null })
        },
        setMaterials: (key, patch) =>
          updateVariant((v) => ({
            ...v,
            materials: { ...v.materials, [key]: typeof patch === 'object' ? { ...v.materials[key], ...patch } : patch },
          })),

        fixtures: () => {
          const s = get()
          return s.variants.find((v) => v.id === s.activeVariant)?.fixtures ?? []
        },

        setActiveVariant: (id) => set({ activeVariant: id, selectedId: null }),
        duplicateVariant: () => {
          const s = get()
          const cur = s.variants.find((v) => v.id === s.activeVariant)
          const nv = {
            ...structuredClone(cur),
            id: uid(),
            name: s.variants.length === 1 ? 'Neu' : `Variante ${s.variants.length + 1}`,
          }
          nv.fixtures = nv.fixtures.map((f) => ({ ...f, id: uid() }))
          set({ variants: [...s.variants, nv], activeVariant: nv.id, selectedId: null })
        },
        renameVariant: (id, name) => set((s) => ({ variants: s.variants.map((v) => (v.id === id ? { ...v, name } : v)) })),
        removeVariant: (id) =>
          set((s) => {
            if (s.variants.length <= 1) return {}
            const variants = s.variants.filter((v) => v.id !== id)
            return { variants, activeVariant: s.activeVariant === id ? variants[0].id : s.activeVariant, selectedId: null }
          }),

        exportProject: () => {
          const { room, images, underlay, wallPhotos, variants, activeVariant } = get()
          return { app: 'bad-planer', version: 1, room, images, underlay, wallPhotos, variants, activeVariant }
        },
        importProject: (data) => {
          if (data?.app !== 'bad-planer') throw new Error('Keine Bad-Planer-Datei')
          const { room, images, underlay, wallPhotos, variants, activeVariant } = data
          set({ room, images, underlay, wallPhotos, variants, activeVariant, selectedId: null })
        },
        resetProject: () => set({ ...initial(), selectedId: null }),
      }
    },
    {
      name: 'bad-planer-v1',
      storage: safeStorage,
      partialize: (s) => ({
        room: s.room,
        images: s.images,
        underlay: s.underlay,
        wallPhotos: s.wallPhotos,
        variants: s.variants,
        activeVariant: s.activeVariant,
        showClearance: s.showClearance,
        showLabels: s.showLabels,
        autoDetect: s.autoDetect,
      }),
    },
  ),
)

export const useActiveVariant = () => useStore((s) => s.variants.find((v) => v.id === s.activeVariant) ?? s.variants[0])
