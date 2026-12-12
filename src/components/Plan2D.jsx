import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useStore, useActivePlan } from '../store'
import { connByType } from '../catalog'
import { bounds, offsetPolygon, wallInfo, labelPoint, polyArea, dist, roomAt, centroid, clearancePoly, checkPlan, vertexName, round1 } from '../geometry'
import { tileAreaCm2, wallTileGeometry } from '../calc'

const fmt = (v) => String(round1(v)).replace('.', ',')
const m2 = (cm2) => (cm2 / 10000).toFixed(2).replace('.', ',')
const pathOf = (pts) => (pts.length ? 'M' + pts.map((p) => `${p.x},${p.z}`).join('L') + 'Z' : '')

const TOOL_HINTS = {
  select: 'Klicken = auswählen · Ziehen = verschieben (ausgewählte Räume/Flächen werden erst nach Auswahl verschiebbar) · Leere Fläche ziehen = Ansicht verschieben · Mausrad = Zoom',
  rect: 'Rechteck aufziehen: Maustaste drücken, ziehen, loslassen.',
  poly: 'Ecken anklicken · Länge eintippen + Enter setzt die nächste Ecke in Mausrichtung · Shift = freier Winkel · Klick auf ersten Punkt oder Enter = schließen · Rücktaste = letzte Ecke weg · Esc = abbrechen',
}
const TOOL_NAMES = { room: 'Raum', tile: 'Fliesenfläche (Boden)', screed: 'Estrichzone' }

function FixtureShape({ f, sel }) {
  const w = f.w
  const d = f.d
  const stroke = sel ? '#2f7cf6' : '#4b5560'
  const fill = f.type === 'rug' ? f.color + '99' : f.mount === 'opening' ? '#ffffff' : f.color
  const common = { stroke, strokeWidth: sel ? 2 : 1, vectorEffect: 'non-scaling-stroke' }
  const extras = []
  const L = (x1, y1, x2, y2, k, p = {}) => extras.push(<line key={k} x1={x1} y1={y1} x2={x2} y2={y2} {...common} strokeWidth={1} {...p} />)
  switch (f.type) {
    case 'door': {
      const sx = f.hinge === 'right' ? 1 : -1
      const sy = f.swing === 'out' ? -1 : 1
      const hx = (sx * w) / 2
      const hy = (sy * d) / 2
      const leaf = w - 8
      L(hx, hy, hx, hy + sy * leaf, 'leaf', { strokeWidth: 2 })
      extras.push(<path key="arc" d={`M${hx},${hy + sy * leaf} A${leaf},${leaf} 0 0 ${sx * sy > 0 ? 1 : 0} ${hx - sx * leaf},${hy}`} fill="none" {...common} strokeDasharray="4 3" strokeWidth={1} />)
      break
    }
    case 'window':
      L(-w / 2, 0, w / 2, 0, 'm')
      L(-w / 2, -d / 4, w / 2, -d / 4, 'a')
      L(-w / 2, d / 4, w / 2, d / 4, 'b')
      break
    case 'wc':
      extras.push(<ellipse key="b" cx={0} cy={d * 0.12} rx={w * 0.38} ry={d * 0.32} fill="none" {...common} strokeWidth={1} />)
      break
    case 'sink':
    case 'doublesink':
    case 'kitchen_sink': {
      const n = f.type === 'doublesink' ? [-w / 4, w / 4] : [0]
      n.forEach((x, i) => extras.push(<ellipse key={i} cx={x} cy={d * 0.08} rx={Math.min(w / n.length, d) * 0.32} ry={d * 0.28} fill="#eef2f4" {...common} strokeWidth={1} />))
      break
    }
    case 'bathtub':
      extras.push(<rect key="i" x={-w / 2 + 6} y={-d / 2 + 6} width={w - 12} height={d - 12} rx={Math.min(w, d) * 0.3} fill="#eef3f6" {...common} strokeWidth={1} />)
      break
    case 'shower':
      L(-w / 2, -d / 2, w / 2, d / 2, 'a')
      L(w / 2, -d / 2, -w / 2, d / 2, 'b')
      break
    case 'bed':
      extras.push(<rect key="hb" x={-w / 2} y={-d / 2} width={w} height={6} fill="#8d7b67" {...common} strokeWidth={1} />)
      ;(w > 140 ? [-w / 4, w / 4] : [0]).forEach((x, i) => extras.push(<rect key={'p' + i} x={x - Math.min(35, w / 2 - 8)} y={-d / 2 + 12} width={Math.min(70, w - 16)} height={35} rx={6} fill="#fff" {...common} strokeWidth={1} />))
      L(-w / 2, -d / 2 + 60, w / 2, -d / 2 + 60, 'dc', { strokeDasharray: '3 3' })
      break
    case 'sofa':
    case 'armchair':
      extras.push(<rect key="bk" x={-w / 2} y={-d / 2} width={w} height={d * 0.25} fill="none" {...common} strokeWidth={1} />)
      extras.push(<rect key="al" x={-w / 2} y={-d / 2} width={Math.min(20, w * 0.15)} height={d} fill="none" {...common} strokeWidth={1} />)
      extras.push(<rect key="ar" x={w / 2 - Math.min(20, w * 0.15)} y={-d / 2} width={Math.min(20, w * 0.15)} height={d} fill="none" {...common} strokeWidth={1} />)
      break
    case 'hob':
      ;[
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ].forEach(([a, b], i) => extras.push(<circle key={i} cx={(a * w) / 4.5} cy={(b * d) / 4.5} r={Math.min(w, d) / 7} fill="none" {...common} strokeWidth={1} />))
      break
    case 'chair':
      L(-w / 2 + 3, -d / 2 + 4, w / 2 - 3, -d / 2 + 4, 'bk', { strokeWidth: 3 })
      break
    case 'wardrobe':
    case 'dresser':
    case 'kitchen_base':
    case 'dishwasher':
    case 'fridge':
    case 'tallcab':
    case 'vanity':
      L(-w / 2, d / 2 - 4, w / 2, d / 2 - 4, 'fr')
      break
    default:
  }
  return (
    <>
      <rect x={-w / 2} y={-d / 2} width={w} height={d} rx={f.type === 'rug' ? 4 : 1} fill={fill} fillOpacity={f.mount === 'wall' ? 0.6 : 0.92} {...common} strokeDasharray={f.mount === 'wall' ? '5 3' : undefined} />
      {extras}
    </>
  )
}

export default function Plan2D() {
  const plan = useActivePlan()
  const tool = useStore((s) => s.tool)
  const shape = useStore((s) => s.shape)
  const snap = useStore((s) => s.snap)
  const selected = useStore((s) => s.selected)
  const showLabels = useStore((s) => s.showLabels)
  const showDims = useStore((s) => s.showDims)
  const showClearance = useStore((s) => s.showClearance)
  const st = useStore.getState

  const wrap = useRef()
  const svg = useRef()
  const [size, setSize] = useState({ w: 800, h: 600 })
  const [vp, setVp] = useState({ s: 1.6, ox: 80, oy: 80 })
  const [draft, setDraft] = useState([])
  const [hover, setHover] = useState(null)
  const [typed, setTyped] = useState('')
  const [rectDraft, setRectDraft] = useState(null)
  const [editDim, setEditDim] = useState(null)
  const drag = useRef(null)
  const shift = useRef(false)
  const fitted = useRef(false)

  const drawing = tool !== 'select'
  const mode = drawing ? shape : 'select'

  // ----- Ansicht -----
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }))
    ro.observe(wrap.current)
    return () => ro.disconnect()
  }, [])

  const fit = useCallback(() => {
    const polys = plan.rooms.map((r) => offsetPolygon(r.points, r.wallThickness ?? 12))
    if (!polys.length) {
      setVp({ s: 1.5, ox: 80, oy: 80 })
      return
    }
    const b = bounds(polys)
    const bw = Math.max(50, b.x1 - b.x0)
    const bh = Math.max(50, b.z1 - b.z0)
    const s = Math.min((size.w - 80) / bw, (size.h - 170) / bh, 6)
    setVp({ s, ox: (size.w - bw * s) / 2 - b.x0 * s, oy: (size.h - bh * s) / 2 - b.z0 * s + 25 })
  }, [plan.rooms, size])

  // Automatisch einpassen, solange der Nutzer die Ansicht nicht selbst verschoben/gezoomt hat
  useEffect(() => {
    if (!fitted.current && size.w > 100) fit()
  }, [size.w, size.h]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const onFit = () => fit()
    window.addEventListener('plan:fit', onFit)
    return () => window.removeEventListener('plan:fit', onFit)
  }, [fit])

  useEffect(() => {
    const el = svg.current
    const onWheel = (e) => {
      e.preventDefault()
      fitted.current = true
      const r = el.getBoundingClientRect()
      const mx = e.clientX - r.left
      const my = e.clientY - r.top
      setVp((v) => {
        const s = Math.min(20, Math.max(0.15, v.s * Math.exp(-e.deltaY * 0.0015)))
        return { s, ox: mx - ((mx - v.ox) * s) / v.s, oy: my - ((my - v.oy) * s) / v.s }
      })
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  const toWorld = (e) => {
    const r = svg.current.getBoundingClientRect()
    return { x: (e.clientX - r.left - vp.ox) / vp.s, z: (e.clientY - r.top - vp.oy) / vp.s }
  }
  const toScreen = (p) => ({ x: p.x * vp.s + vp.ox, y: p.z * vp.s + vp.oy })

  // ----- Fangen -----
  const allVertices = useMemo(() => [...plan.rooms.flatMap((r) => r.points), ...plan.screedZones.flatMap((z) => z.points), ...plan.tileAreas.filter((a) => a.points).flatMap((a) => a.points)], [plan])

  const snapPoint = (raw, { from = null, exclude = null, free = false } = {}) => {
    const tol = 10 / vp.s
    let best = null
    for (const v of allVertices) {
      if (v === exclude) continue
      const d = dist(v, raw)
      if (d < tol && (!best || d < best.d)) best = { d, p: v }
    }
    if (draft.length >= 3 && dist(draft[0], raw) < tol) return { ...draft[0], close: true }
    if (best) return { x: best.p.x, z: best.p.z, vertex: true }
    const step = snap || 1
    if (from && !free) {
      const dx = raw.x - from.x
      const dz = raw.z - from.z
      const a = Math.round(Math.atan2(dz, dx) / (Math.PI / 4)) * (Math.PI / 4)
      const len = Math.round(Math.hypot(dx, dz) / step) * step
      return { x: round1(from.x + Math.cos(a) * len), z: round1(from.z + Math.sin(a) * len) }
    }
    let p = { x: Math.round(raw.x / step) * step, z: Math.round(raw.z / step) * step }
    // an Fluchten benachbarter Ecken ausrichten
    for (const v of allVertices) {
      if (v === exclude) continue
      if (Math.abs(v.x - raw.x) < tol) p.x = v.x
      if (Math.abs(v.z - raw.z) < tol) p.z = v.z
    }
    return p
  }

  // ----- Zeichnen abschließen -----
  const finishPoly = (pts) => {
    if (pts.length < 3 || polyArea(pts) < 100) return
    const clean = pts.map((p) => ({ x: round1(p.x), z: round1(p.z) }))
    if (tool === 'room') st().addRoom(clean)
    else if (tool === 'tile') st().addTileArea({ kind: 'floor', roomId: roomAt(plan.rooms, centroid(clean))?.id ?? null, points: clean })
    else if (tool === 'screed') st().addScreedZone(clean)
    setDraft([])
    setTyped('')
  }

  useEffect(() => {
    setDraft([])
    setTyped('')
    setRectDraft(null)
  }, [tool, shape])

  // Tastatur beim Zeichnen
  useEffect(() => {
    const down = (e) => {
      if (e.key === 'Shift') shift.current = true
      if (['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return
      if (!drawing) return
      if (e.key === 'Escape') {
        if (draft.length || rectDraft) {
          setDraft([])
          setRectDraft(null)
          setTyped('')
        } else st().setTool('select')
        e.stopPropagation()
        return
      }
      if (mode !== 'poly') return
      if (/^[0-9]$/.test(e.key) || ((e.key === ',' || e.key === '.') && !typed.includes(','))) {
        if (draft.length) setTyped((t) => t + (e.key === '.' ? ',' : e.key))
        e.preventDefault()
      } else if (e.key === 'Backspace') {
        e.preventDefault()
        if (typed) setTyped((t) => t.slice(0, -1))
        else setDraft((d) => d.slice(0, -1))
      } else if (e.key === 'Enter') {
        e.preventDefault()
        const len = parseFloat(typed.replace(',', '.'))
        if (typed && len > 0 && draft.length) {
          const last = draft[draft.length - 1]
          const target = hover ?? { x: last.x + 1, z: last.z }
          let dx = target.x - last.x
          let dz = target.z - last.z
          if (Math.hypot(dx, dz) < 0.01) {
            dx = 1
            dz = 0
          }
          const a = shift.current ? Math.atan2(dz, dx) : Math.round(Math.atan2(dz, dx) / (Math.PI / 4)) * (Math.PI / 4)
          setDraft((d) => [...d, { x: round1(last.x + Math.cos(a) * len), z: round1(last.z + Math.sin(a) * len) }])
          setTyped('')
        } else if (draft.length >= 3) finishPoly(draft)
      }
    }
    const up = (e) => {
      if (e.key === 'Shift') shift.current = false
    }
    window.addEventListener('keydown', down, true)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down, true)
      window.removeEventListener('keyup', up)
    }
  })

  // ----- Maus -----
  const startDrag = (e, d) => {
    e.stopPropagation()
    if (e.button !== 0) return
    drag.current = { ...d, sx: e.clientX, sy: e.clientY, moved: false }
    svg.current.setPointerCapture(e.pointerId)
  }

  const onBgDown = (e) => {
    setEditDim(null)
    const w = toWorld(e)
    if (e.button === 1 || e.button === 2 || (e.button === 0 && !drawing)) {
      drag.current = { type: 'pan', sx: e.clientX, sy: e.clientY, ox: vp.ox, oy: vp.oy, moved: false, click: e.button === 0 }
      svg.current.setPointerCapture(e.pointerId)
      return
    }
    if (e.button !== 0) return
    if (mode === 'rect') {
      const a = snapPoint(w)
      setRectDraft({ a, b: a })
      drag.current = { type: 'rect', moved: true }
      svg.current.setPointerCapture(e.pointerId)
    } else if (mode === 'poly') {
      const p = snapPoint(w, { from: draft[draft.length - 1], free: shift.current })
      if (p.close) finishPoly(draft)
      else if (!draft.length || dist(p, draft[draft.length - 1]) > 0.5) setDraft((d) => [...d, { x: p.x, z: p.z }])
      setTyped('')
    }
  }

  const onMove = (e) => {
    const w = toWorld(e)
    const d = drag.current
    if (!d) {
      if (mode === 'poly') setHover(snapPoint(w, { from: draft[draft.length - 1], free: shift.current }))
      else if (mode === 'rect') setHover(snapPoint(w))
      else setHover(null)
      return
    }
    if (!d.moved) {
      if (Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 3) return
      d.moved = true
      if (d.type !== 'pan') {
        st().beginChange()
        st().setDragging(true)
      }
    }
    const step = snap || 1
    switch (d.type) {
      case 'pan':
        fitted.current = true
        setVp((v) => ({ ...v, ox: d.ox + e.clientX - d.sx, oy: d.oy + e.clientY - d.sy }))
        break
      case 'rect':
        setRectDraft((r) => r && { ...r, b: snapPoint(w) })
        break
      case 'fixture':
        st().moveFixture(d.id, w.x + d.offX, w.z + d.offZ, false)
        break
      case 'conn':
        st().moveConnection(d.id, w.x + d.offX, w.z + d.offZ, false)
        break
      case 'translate': {
        const tx = Math.round((w.x - d.start.x) / step) * step
        const tz = Math.round((w.z - d.start.z) / step) * step
        if (tx !== d.done.x || tz !== d.done.z) {
          st().translateItem(d.kind, d.id, tx - d.done.x, tz - d.done.z, false)
          d.done = { x: tx, z: tz }
        }
        break
      }
      case 'vertex': {
        const p = snapPoint(w, { exclude: d.orig[d.i] })
        st().setPoints(
          d.kind,
          d.id,
          d.orig.map((q, k) => (k === d.i ? { x: round1(p.x), z: round1(p.z) } : q)),
          false,
        )
        break
      }
      default:
    }
  }

  const onUp = (e) => {
    const d = drag.current
    drag.current = null
    if (svg.current.hasPointerCapture?.(e.pointerId)) svg.current.releasePointerCapture(e.pointerId)
    st().setDragging(false)
    if (!d) return
    if (d.type === 'pan' && !d.moved && d.click) st().select(null)
    if (d.type === 'rect' && rectDraft) {
      const { a, b } = rectDraft
      setRectDraft(null)
      if (Math.abs(a.x - b.x) >= 10 && Math.abs(a.z - b.z) >= 10) {
        const pts = [
          { x: Math.min(a.x, b.x), z: Math.min(a.z, b.z) },
          { x: Math.max(a.x, b.x), z: Math.min(a.z, b.z) },
          { x: Math.max(a.x, b.x), z: Math.max(a.z, b.z) },
          { x: Math.min(a.x, b.x), z: Math.max(a.z, b.z) },
        ]
        finishPoly(pts)
      }
    }
  }

  const sel = (kind, id) => selected?.kind === kind && selected.id === id

  const onItemDown = (kind, item) => (e) => {
    if (drawing) return
    setEditDim(null)
    const w = toWorld(e)
    const wasSelected = sel(kind, item.id)
    st().select({ kind, id: item.id })
    if (item.locked) {
      e.stopPropagation()
      return
    }
    if (kind === 'fixture' || kind === 'conn') startDrag(e, { type: kind, id: item.id, offX: item.x - w.x, offZ: item.z - w.z })
    else if (wasSelected) startDrag(e, { type: 'translate', kind, id: item.id, start: w, done: { x: 0, z: 0 } })
    else e.stopPropagation()
  }

  // ----- Ableitungen -----
  const issues = useMemo(() => checkPlan(plan.fixtures, plan.rooms), [plan.fixtures, plan.rooms])
  const errIds = useMemo(() => new Set(issues.filter((i) => i.level === 'error').flatMap((i) => i.ids)), [issues])
  const warnIds = useMemo(() => new Set(issues.filter((i) => i.level === 'warn').map((i) => i.ids[0])), [issues])
  const tileById = Object.fromEntries(plan.tileTypes.map((t) => [t.id, t]))
  const px = (n) => n / vp.s // Bildschirm-Pixel in cm
  const selItem = selected && plan[{ room: 'rooms', tile: 'tileAreas', screed: 'screedZones' }[selected.kind]]?.find((i) => i.id === selected.id)
  const selPoly = selItem?.points && !selItem.locked ? selItem : null

  const gridStep = vp.s * 10 >= 8 ? 10 : vp.s * 50 >= 8 ? 50 : 100
  const majorStep = gridStep === 10 ? 100 : 500
  const view0 = { x: -vp.ox / vp.s, z: -vp.oy / vp.s }
  const viewW = size.w / vp.s
  const viewH = size.h / vp.s

  const textProps = (fs, extra = {}) => ({ fontSize: px(fs), textAnchor: 'middle', dominantBaseline: 'central', style: { pointerEvents: 'none', userSelect: 'none' }, ...extra })
  const readable = (deg) => (deg > 90 || deg < -90 ? deg + 180 : deg)

  const lastPt = draft[draft.length - 1]
  const segLen = lastPt && hover ? dist(lastPt, hover) : null

  return (
    <div className={'plan2d' + (drawing ? ' drawing' : '')} ref={wrap}>
      <svg ref={svg} width="100%" height="100%" onPointerDown={onBgDown} onPointerMove={onMove} onPointerUp={onUp} onContextMenu={(e) => e.preventDefault()} onPointerLeave={() => setHover(null)}>
        <defs>
          <pattern id="grid-minor" width={gridStep} height={gridStep} patternUnits="userSpaceOnUse">
            <path d={`M${gridStep},0L0,0L0,${gridStep}`} fill="none" stroke="#e3e7ec" strokeWidth={px(1)} />
          </pattern>
          <pattern id="grid-major" width={majorStep} height={majorStep} patternUnits="userSpaceOnUse">
            <rect width={majorStep} height={majorStep} fill="url(#grid-minor)" />
            <path d={`M${majorStep},0L0,0L0,${majorStep}`} fill="none" stroke="#cdd4dc" strokeWidth={px(1)} />
          </pattern>
          <pattern id="hatch" width={8} height={8} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width={8} height={8} fill="#cfc8bb" fillOpacity={0.55} />
            <line x1={0} y1={0} x2={0} y2={8} stroke="#8f8676" strokeWidth={1.4} />
          </pattern>
          {plan.tileTypes.map((t) => (
            <pattern key={t.id} id={'tile-' + t.id} width={t.w} height={t.h} patternUnits="userSpaceOnUse">
              <rect width={t.w} height={t.h} fill={t.grout} />
              <rect x={0.4} y={0.4} width={t.w - 0.8} height={t.h - 0.8} fill={t.color} />
            </pattern>
          ))}
        </defs>
        <g transform={`translate(${vp.ox},${vp.oy}) scale(${vp.s})`}>
          <rect x={view0.x} y={view0.z} width={viewW} height={viewH} fill="url(#grid-major)" style={{ pointerEvents: 'none' }} />

          {/* Räume: Wände + Boden */}
          {plan.rooms.map((r) => {
            const outer = offsetPolygon(r.points, r.wallThickness ?? 12)
            const selR = sel('room', r.id)
            return (
              <g key={r.id} className="item">
                <path d={pathOf(outer) + pathOf([...r.points].reverse())} fill={selR ? '#3d6fb8' : '#59606a'} fillRule="evenodd" onPointerDown={onItemDown('room', r)} />
                <path d={pathOf(r.points)} fill={r.floorColor || '#f4f1ec'} stroke={selR ? '#2f7cf6' : '#3a3f45'} strokeWidth={selR ? 2 : 1} vectorEffect="non-scaling-stroke" onPointerDown={onItemDown('room', r)} />
              </g>
            )
          })}

          {/* Estrichzonen */}
          {plan.screedZones.map((z) => (
            <g key={z.id} className="item">
              <path d={pathOf(z.points)} fill="url(#hatch)" stroke={sel('screed', z.id) ? '#2f7cf6' : '#8f8676'} strokeWidth={sel('screed', z.id) ? 2 : 1} strokeDasharray="6 3" vectorEffect="non-scaling-stroke" onPointerDown={onItemDown('screed', z)} />
            </g>
          ))}

          {/* Fliesenflächen Boden */}
          {plan.tileAreas
            .filter((a) => a.kind === 'floor')
            .map((a) => (
              <g key={a.id} className="item">
                <path d={pathOf(a.points)} fill={tileById[a.tileTypeId] ? `url(#tile-${a.tileTypeId})` : '#ddd'} fillOpacity={0.85} stroke={sel('tile', a.id) ? '#2f7cf6' : '#6f8a73'} strokeWidth={sel('tile', a.id) ? 2.5 : 1.2} vectorEffect="non-scaling-stroke" onPointerDown={onItemDown('tile', a)} />
              </g>
            ))}

          {/* Fliesenflächen Wand (als Band an der Wand) */}
          {plan.tileAreas
            .filter((a) => a.kind === 'wall')
            .map((a) => {
              const g = wallTileGeometry(a, plan.rooms, plan.fixtures)
              if (!g) return null
              const { wall: w } = g
              const off = 3.5
              const p1 = { x: w.p.x + w.u.x * g.from + w.n.x * off, z: w.p.z + w.u.z * g.from + w.n.z * off }
              const p2 = { x: w.p.x + w.u.x * g.to + w.n.x * off, z: w.p.z + w.u.z * g.to + w.n.z * off }
              const t = tileById[a.tileTypeId]
              return (
                <line key={a.id} className="item" x1={p1.x} y1={p1.z} x2={p2.x} y2={p2.z} stroke={sel('tile', a.id) ? '#2f7cf6' : t?.color ?? '#ccc'} strokeWidth={sel('tile', a.id) ? 7 : 5} vectorEffect="non-scaling-stroke" strokeLinecap="butt" style={{ filter: 'drop-shadow(0 0 0.6px #555)' }} onPointerDown={onItemDown('tile', a)} />
              )
            })}

          {/* Bewegungsflächen */}
          {showClearance &&
            plan.fixtures.map((f) => {
              const c = clearancePoly(f)
              return c ? <path key={'c' + f.id} d={pathOf(c)} fill={warnIds.has(f.id) ? '#f0a020' : '#3bb273'} fillOpacity={0.16} stroke={warnIds.has(f.id) ? '#f0a020' : '#3bb273'} strokeOpacity={0.6} strokeDasharray="4 3" strokeWidth={1} vectorEffect="non-scaling-stroke" style={{ pointerEvents: 'none' }} /> : null
            })}

          {/* Objekte */}
          {[...plan.fixtures]
            .sort((a, b) => (a.type === 'rug' ? -1 : 0) - (b.type === 'rug' ? -1 : 0) || (a.mount === 'wall') - (b.mount === 'wall'))
            .map((f) => {
              const s = sel('fixture', f.id)
              return (
                <g key={f.id} className={'item fixture' + (f.locked ? ' locked' : '')} transform={`translate(${f.x},${f.z}) rotate(${-f.rot})`} onPointerDown={onItemDown('fixture', f)}>
                  <FixtureShape f={f} sel={s} />
                  {errIds.has(f.id) && <rect x={-f.w / 2} y={-f.d / 2} width={f.w} height={f.d} fill="#e0453a" fillOpacity={0.3} stroke="#e0453a" strokeWidth={2} vectorEffect="non-scaling-stroke" />}
                </g>
              )
            })}

          {/* Anschlüsse */}
          {plan.connections.map((c) => {
            const def = connByType[c.type]
            const s = sel('conn', c.id)
            const fr = { x: Math.sin((c.rot * Math.PI) / 180), z: Math.cos((c.rot * Math.PI) / 180) }
            const r = px(s ? 7.5 : 6)
            return (
              <g key={c.id} className={'item conn' + (c.locked ? ' locked' : '')} onPointerDown={onItemDown('conn', c)}>
                {def.mount === 'ceiling' ? (
                  <g transform={`translate(${c.x},${c.z})`}>
                    <circle r={r * 1.3} fill="#fff" stroke={def.color} strokeWidth={2} vectorEffect="non-scaling-stroke" />
                    <path d={`M${-r},${-r}L${r},${r}M${r},${-r}L${-r},${r}`} stroke={def.color} strokeWidth={2} vectorEffect="non-scaling-stroke" />
                  </g>
                ) : (
                  <circle cx={c.x} cy={c.z} r={r} fill={def.color} stroke={s ? '#2f7cf6' : '#fff'} strokeWidth={s ? 3 : 1.5} vectorEffect="non-scaling-stroke" />
                )}
                {showLabels && (
                  <text x={c.x + fr.x * px(def.mount === 'wall' ? 14 : 0)} y={c.z + fr.z * px(def.mount === 'wall' ? 14 : 0) + (def.mount === 'wall' ? 0 : px(14))} {...textProps(9.5)} fill={def.color} fontWeight="700" stroke="#fff" strokeWidth={px(3)} paintOrder="stroke">
                    {def.code}
                    {def.mount === 'wall' && (s || vp.s >= 2.5) ? ` ${fmt(c.y)}` : ''}
                  </text>
                )}
              </g>
            )
          })}

          {/* Beschriftungen */}
          {plan.rooms.map((r) => {
            const lp = labelPoint(r.points)
            const a = polyArea(r.points)
            return (
              <g key={'l' + r.id} style={{ pointerEvents: 'none' }}>
                <text x={lp.x} y={lp.z - px(8)} {...textProps(13)} fontWeight="700" fill="#2b333b">
                  {r.locked ? '🔒 ' : ''}
                  {r.name}
                </text>
                <text x={lp.x} y={lp.z + px(8)} {...textProps(11)} fill="#56606a">
                  {m2(a)} m² · Estrich {fmt(r.screed)} cm
                </text>
              </g>
            )
          })}
          {showLabels &&
            plan.fixtures.map((f) => (
              <text key={'t' + f.id} x={f.x} y={f.z} {...textProps(10)} fill="#1f2a33" stroke="#fff" strokeWidth={px(3)} paintOrder="stroke">
                {f.locked ? '🔒 ' : ''}
                {f.name}
              </text>
            ))}
          {plan.tileAreas.map((a) => {
            const t = tileById[a.tileTypeId]
            if (a.kind === 'floor') {
              const lp = labelPoint(a.points)
              return (
                <text key={'ta' + a.id} x={lp.x} y={lp.z + px(24)} {...textProps(10)} fill="#2e5a35" fontWeight="600" stroke="#fff" strokeWidth={px(3)} paintOrder="stroke">
                  ▦ {m2(polyArea(a.points))} m² {t ? `· ${t.w}×${t.h}` : ''}
                </text>
              )
            }
            if (!sel('tile', a.id)) return null
            const g = wallTileGeometry(a, plan.rooms, plan.fixtures)
            if (!g) return null
            const mid = (g.from + g.to) / 2
            const p = { x: g.wall.p.x + g.wall.u.x * mid + g.wall.n.x * px(22), z: g.wall.p.z + g.wall.u.z * mid + g.wall.n.z * px(22) }
            return (
              <text key={'ta' + a.id} x={p.x} y={p.z} {...textProps(10)} fill="#2f7cf6" fontWeight="700" stroke="#fff" strokeWidth={px(3)} paintOrder="stroke">
                {m2(tileAreaCm2(a, plan.rooms, plan.fixtures))} m²
              </text>
            )
          })}
          {plan.screedZones.map((z) => {
            const lp = labelPoint(z.points)
            return (
              <text key={'sz' + z.id} x={lp.x} y={lp.z - px(22)} {...textProps(10)} fill="#5d5546" fontWeight="600" stroke="#fff" strokeWidth={px(3)} paintOrder="stroke">
                {z.locked ? '🔒 ' : ''}Estrich {fmt(z.thickness)} cm
              </text>
            )
          })}

          {/* Maße der Wände (lichte Innenmaße) + Eckbezeichnungen */}
          {showDims &&
            plan.rooms.map((r) =>
              r.points.map((_, i) => {
                const w = wallInfo(r.points, i)
                const mid = { x: (w.p.x + w.q.x) / 2 + w.n.x * px(11), z: (w.p.z + w.q.z) / 2 + w.n.z * px(11) }
                const deg = readable((Math.atan2(w.u.z, w.u.x) * 180) / Math.PI)
                const editable = sel('room', r.id) && !r.locked
                return (
                  <text
                    key={r.id + 'd' + i}
                    x={mid.x}
                    y={mid.z}
                    {...textProps(10.5)}
                    transform={`rotate(${deg},${mid.x},${mid.z})`}
                    fill={editable ? '#2f7cf6' : '#3a3f45'}
                    fontWeight={editable ? 700 : 500}
                    stroke="#fff"
                    strokeWidth={px(3)}
                    paintOrder="stroke"
                    className={editable ? 'dim editable' : 'dim'}
                    style={editable ? { cursor: 'text', userSelect: 'none' } : { pointerEvents: 'none', userSelect: 'none' }}
                    onPointerDown={(e) => editable && e.stopPropagation()}
                    onClick={(e) => {
                      if (!editable) return
                      e.stopPropagation()
                      const sp = toScreen(mid)
                      setEditDim({ roomId: r.id, i, x: sp.x, y: sp.y, value: fmt(w.L) })
                    }}
                  >
                    {fmt(w.L)}
                  </text>
                )
              }),
            )}
          {plan.rooms.map((r) =>
            r.points.map((p, i) => {
              const N = r.points.length
              const a = wallInfo(r.points, (i - 1 + N) % N).n
              const b = wallInfo(r.points, i).n
              const off = (r.wallThickness ?? 12) + px(9)
              return (
                <text key={r.id + 'v' + i} x={p.x - (a.x + b.x) * off * 0.7} y={p.z - (a.z + b.z) * off * 0.7} {...textProps(9)} fill="#8a939c" fontWeight="600">
                  {vertexName(i)}
                </text>
              )
            }),
          )}

          {/* Griffe zum Bearbeiten von Ecken */}
          {selPoly &&
            !drawing &&
            selPoly.points.map((p, i) => {
              const q = selPoly.points[(i + 1) % selPoly.points.length]
              const mid = { x: (p.x + q.x) / 2, z: (p.z + q.z) / 2 }
              return (
                <g key={'h' + i}>
                  <rect
                    x={mid.x - px(4)}
                    y={mid.z - px(4)}
                    width={px(8)}
                    height={px(8)}
                    className="handle mid"
                    onPointerDown={(e) => {
                      const np = { x: round1(mid.x), z: round1(mid.z) }
                      if (selected.kind === 'room') st().insertVertex(selPoly.id, i, np)
                      else st().setPoints(selected.kind, selPoly.id, [...selPoly.points.slice(0, i + 1), np, ...selPoly.points.slice(i + 1)])
                      const pts = [...selPoly.points.slice(0, i + 1), np, ...selPoly.points.slice(i + 1)]
                      startDrag(e, { type: 'vertex', kind: selected.kind, id: selPoly.id, i: i + 1, orig: pts })
                      drag.current.moved = true
                    }}
                  >
                    <title>Klicken und ziehen: neue Ecke einfügen</title>
                  </rect>
                  <circle
                    cx={p.x}
                    cy={p.z}
                    r={px(6)}
                    className="handle"
                    onPointerDown={(e) => startDrag(e, { type: 'vertex', kind: selected.kind, id: selPoly.id, i, orig: selPoly.points })}
                    onDoubleClick={(e) => {
                      e.stopPropagation()
                      st().removeVertex(selected.kind, selPoly.id, i)
                    }}
                  >
                    <title>Ziehen = Ecke verschieben · Doppelklick = Ecke löschen</title>
                  </circle>
                </g>
              )
            })}

          {/* Entwurf (Zeichnen) */}
          {rectDraft && (
            <g style={{ pointerEvents: 'none' }}>
              <rect x={Math.min(rectDraft.a.x, rectDraft.b.x)} y={Math.min(rectDraft.a.z, rectDraft.b.z)} width={Math.abs(rectDraft.b.x - rectDraft.a.x)} height={Math.abs(rectDraft.b.z - rectDraft.a.z)} className="draft" vectorEffect="non-scaling-stroke" />
              <text x={(rectDraft.a.x + rectDraft.b.x) / 2} y={Math.min(rectDraft.a.z, rectDraft.b.z) - px(12)} {...textProps(12)} fill="#2f7cf6" fontWeight="700">
                {fmt(Math.abs(rectDraft.b.x - rectDraft.a.x))} cm
              </text>
              <text x={Math.max(rectDraft.a.x, rectDraft.b.x) + px(12)} y={(rectDraft.a.z + rectDraft.b.z) / 2} {...textProps(12)} fill="#2f7cf6" fontWeight="700" transform={`rotate(90,${Math.max(rectDraft.a.x, rectDraft.b.x) + px(12)},${(rectDraft.a.z + rectDraft.b.z) / 2})`}>
                {fmt(Math.abs(rectDraft.b.z - rectDraft.a.z))} cm
              </text>
            </g>
          )}
          {draft.length > 0 && (
            <g style={{ pointerEvents: 'none' }}>
              <polyline points={[...draft, ...(hover ? [hover] : [])].map((p) => `${p.x},${p.z}`).join(' ')} className="draft" fill="none" vectorEffect="non-scaling-stroke" />
              {draft.map((p, i) => (
                <circle key={i} cx={p.x} cy={p.z} r={px(i === 0 ? 6 : 4)} fill={i === 0 ? '#fff' : '#2f7cf6'} stroke="#2f7cf6" strokeWidth={2} vectorEffect="non-scaling-stroke" />
              ))}
              {draft.slice(1).map((p, i) => {
                const a = draft[i]
                return (
                  <text key={'l' + i} x={(a.x + p.x) / 2} y={(a.z + p.z) / 2 - px(10)} {...textProps(11)} fill="#2f7cf6">
                    {fmt(dist(a, p))}
                  </text>
                )
              })}
            </g>
          )}
          {hover && drawing && (
            <g style={{ pointerEvents: 'none' }}>
              <circle cx={hover.x} cy={hover.z} r={px(hover.close || hover.vertex ? 7 : 3.5)} fill={hover.close ? '#3bb273' : '#2f7cf6'} fillOpacity={0.8} />
              {segLen != null && (
                <text x={hover.x + px(14)} y={hover.z - px(14)} {...textProps(12, { textAnchor: 'start' })} fill="#2f7cf6" fontWeight="700" stroke="#fff" strokeWidth={px(3)} paintOrder="stroke">
                  {typed ? `${typed} cm ↵` : `${fmt(segLen)} cm`}
                </text>
              )}
            </g>
          )}
        </g>
      </svg>

      {editDim && (
        <input
          className="dim-edit"
          autoFocus
          style={{ left: editDim.x, top: editDim.y }}
          defaultValue={editDim.value}
          onFocus={(e) => e.target.select()}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              const v = parseFloat(e.target.value.replace(',', '.'))
              if (v > 0) st().setWallLength(editDim.roomId, editDim.i, v)
              setEditDim(null)
            } else if (e.key === 'Escape') setEditDim(null)
          }}
          onBlur={() => setEditDim(null)}
          title="Neue Wandlänge in cm, Enter zum Übernehmen"
        />
      )}

      <div className="plan-tools">
        <button className={tool === 'select' ? 'on' : ''} onClick={() => st().setTool('select')} title="Auswählen und verschieben (Esc)">
          ↖ Auswählen
        </button>
        <button className={tool === 'room' ? 'on' : ''} onClick={() => st().setTool('room')} title="Raum zeichnen">
          ▭ Raum
        </button>
        <button className={tool === 'tile' ? 'on' : ''} onClick={() => st().setTool('tile')} title="Fliesenfläche auf dem Boden zeichnen">
          ▦ Fliesenfläche
        </button>
        <button className={tool === 'screed' ? 'on' : ''} onClick={() => st().setTool('screed')} title="Bereich mit eigener Estrichstärke zeichnen">
          ▤ Estrichzone
        </button>
        {drawing && (
          <span className="seg">
            <button className={shape === 'rect' ? 'on' : ''} onClick={() => st().setShape('rect')}>
              Rechteck
            </button>
            <button className={shape === 'poly' ? 'on' : ''} onClick={() => st().setShape('poly')}>
              Polygon
            </button>
          </span>
        )}
        <label className="snap" title="Fangraster">
          Raster
          <select value={snap} onChange={(e) => st().setSnap(Number(e.target.value))}>
            {[1, 5, 10, 25].map((v) => (
              <option key={v} value={v}>
                {v} cm
              </option>
            ))}
          </select>
        </label>
        <button onClick={fit} title="Alles einpassen">
          ⤢
        </button>
      </div>
      <div className="plan-hint">
        {drawing ? <b>{TOOL_NAMES[tool]} zeichnen: </b> : null}
        {TOOL_HINTS[mode]}
        {drawing && !plan.rooms.length && tool !== 'room' ? ' · Tipp: zuerst einen Raum zeichnen.' : ''}
      </div>
      {!plan.rooms.length && !drawing && (
        <div className="plan-empty">
          <p>Noch kein Raum. Zeichne deinen Raum selbst:</p>
          <button className="on" onClick={() => st().setTool('room')}>
            ▭ Raum zeichnen
          </button>
        </div>
      )}
    </div>
  )
}
