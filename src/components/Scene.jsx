import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { Canvas, useThree, useFrame } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { useStore, useActivePlan } from '../store'
import { connByType } from '../catalog'
import { clearancePoly, footprint, checkPlan, roomAt, floorLevel, frontDir, bounds, offsetPolygon } from '../geometry'
import Rooms from './Room3D'
import Model from './Models'

const M = (cm) => cm / 100
const drag = { kind: null, id: null, offX: 0, offZ: 0, plane: new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), started: false }

function hitPlane(ray) {
  const p = new THREE.Vector3()
  return ray.intersectPlane(drag.plane, p) ? p : null
}

function baseLevel(f, rooms) {
  if (f.mount === 'opening') {
    const fr = frontDir(f.rot)
    return floorLevel(roomAt(rooms, { x: f.x + fr.x * (f.d / 2 + 5), z: f.z + fr.z * (f.d / 2 + 5) }))
  }
  return floorLevel(roomAt(rooms, f))
}

function connLevel(c, rooms) {
  const def = connByType[c.type]
  const room = roomAt(rooms, c) ?? roomAt(rooms, { x: c.x + frontDir(c.rot).x * 2, z: c.z + frontDir(c.rot).z * 2 })
  const level = floorLevel(room)
  return { level, y: def.mount === 'ceiling' ? (room?.height ?? 250) - 0.5 : level + (def.mount === 'wall' ? c.y : 0.3) }
}

// ---- Beschriftungen als normales HTML über dem Canvas (statt drei <Html>, das beim Ausblenden abstürzt) ----
const labelBus = new Map()
const tmpV = new THREE.Vector3()

function LabelSync() {
  useFrame(({ camera, size }) => {
    for (const { el, pos } of labelBus.values()) {
      tmpV.set(pos[0], pos[1], pos[2]).project(camera)
      if (tmpV.z > 1 || Math.abs(tmpV.x) > 1.2 || Math.abs(tmpV.y) > 1.2) {
        el.style.display = 'none'
        continue
      }
      el.style.display = ''
      el.style.transform = `translate(${((tmpV.x + 1) / 2) * size.width}px, ${((1 - tmpV.y) / 2) * size.height}px) translate(-50%, -50%)`
    }
  })
  return null
}

function Labels3D() {
  const plan = useActivePlan()
  const showLabels = useStore((s) => s.showLabels)
  const selected = useStore((s) => s.selected)
  const items = []
  for (const f of plan.fixtures) {
    const sel = selected?.kind === 'fixture' && selected.id === f.id
    if (!showLabels && !sel) continue
    const level = baseLevel(f, plan.rooms)
    items.push({ id: f.id, text: (f.locked ? '🔒 ' : '') + f.name, pos: [M(f.x), M(level + f.elev + f.h) + 0.12, M(f.z)], cls: 'label' + (sel ? ' sel' : '') })
  }
  for (const c of plan.connections) {
    const sel = selected?.kind === 'conn' && selected.id === c.id
    if (!showLabels && !sel) continue
    const def = connByType[c.type]
    const { y } = connLevel(c, plan.rooms)
    const fr = frontDir(c.rot)
    items.push({ id: c.id, text: (c.locked ? '🔒 ' : '') + def.code, pos: [M(c.x + fr.x * 2), M(y) + (def.mount === 'ceiling' ? -0.12 : 0.1), M(c.z + fr.z * 2)], cls: 'label conn' + (sel ? ' sel' : ''), style: { borderColor: def.color, color: sel ? '#fff' : def.color } })
  }
  return (
    <div className="labels3d">
      {items.map((it) => (
        <div
          key={it.id}
          className={it.cls}
          style={{ ...it.style, display: 'none' }}
          ref={(el) => {
            if (el) labelBus.set(it.id, { el, pos: it.pos })
            else labelBus.delete(it.id)
          }}
        >
          {it.text}
        </div>
      ))}
    </div>
  )
}

function startDrag(e, kind, item, level) {
  e.stopPropagation()
  const st = useStore.getState()
  if (st.tool !== 'select') return
  st.select({ kind, id: item.id })
  if (item.locked || e.button !== 0) return
  drag.plane.constant = -M(level)
  const p = hitPlane(e.ray)
  if (!p) return
  drag.kind = kind
  drag.id = item.id
  drag.offX = item.x - p.x * 100
  drag.offZ = item.z - p.z * 100
  drag.started = false
  st.setDragging(true)
}

function Polygon({ pts, y, color, opacity }) {
  const geo = useMemo(() => new THREE.ShapeGeometry(new THREE.Shape(pts.map((p) => new THREE.Vector2(M(p.x), -M(p.z))))), [pts])
  return (
    <mesh geometry={geo} rotation={[-Math.PI / 2, 0, 0]} position={[0, y, 0]} raycast={() => null}>
      <meshBasicMaterial color={color} transparent opacity={opacity} depthWrite={false} />
    </mesh>
  )
}

function Fixture({ f, rooms, error }) {
  const selected = useStore((s) => s.selected?.kind === 'fixture' && s.selected.id === f.id)
  const level = baseLevel(f, rooms)
  return (
    <group>
      <group position={[M(f.x), M(level), M(f.z)]} rotation={[0, (f.rot * Math.PI) / 180, 0]} onPointerDown={(e) => startDrag(e, 'fixture', f, level)}>
        <Model f={f} />
      </group>
      {(selected || error) && <Polygon pts={footprint(f)} y={M(level) + 0.006} color={error ? '#e0453a' : '#2f7cf6'} opacity={0.35} />}
    </group>
  )
}

function Connection({ c, rooms }) {
  const def = connByType[c.type]
  const selected = useStore((s) => s.selected?.kind === 'conn' && s.selected.id === c.id)
  const { level, y } = connLevel(c, rooms)
  const r = selected ? 0.06 : 0.045
  return (
    <group position={[M(c.x), M(y), M(c.z)]} rotation={[0, (c.rot * Math.PI) / 180, 0]} onPointerDown={(e) => startDrag(e, 'conn', c, level)}>
      <mesh rotation={def.mount === 'wall' ? [Math.PI / 2, 0, 0] : [0, 0, 0]}>
        <cylinderGeometry args={[r, r, 0.012, 24]} />
        <meshStandardMaterial color={def.color} emissive={selected ? '#2f7cf6' : def.color} emissiveIntensity={selected ? 0.6 : 0.25} />
      </mesh>
    </group>
  )
}

function DragPlane() {
  const dragging = useStore((s) => s.dragging)
  useEffect(() => {
    const up = () => {
      drag.id = null
      useStore.getState().setDragging(false)
    }
    window.addEventListener('pointerup', up)
    return () => window.removeEventListener('pointerup', up)
  }, [])
  return (
    <mesh
      rotation={[-Math.PI / 2, 0, 0]}
      position={[0, -0.002, 0]}
      onPointerMove={(e) => {
        if (!dragging || !drag.id) return
        const p = hitPlane(e.ray)
        if (!p) return
        const st = useStore.getState()
        if (!drag.started) {
          st.beginChange()
          drag.started = true
        }
        if (drag.kind === 'fixture') st.moveFixture(drag.id, p.x * 100 + drag.offX, p.z * 100 + drag.offZ, false)
        else st.moveConnection(drag.id, p.x * 100 + drag.offX, p.z * 100 + drag.offZ, false)
      }}
    >
      <planeGeometry args={[400, 400]} />
      <meshBasicMaterial transparent opacity={0} depthWrite={false} />
    </mesh>
  )
}

function CameraRig() {
  const plan = useActivePlan()
  const { camera, controls, size } = useThree()
  const hasRooms = plan.rooms.length > 0
  const aspect = size.width / Math.max(1, size.height)
  useEffect(() => {
    const go = () => {
      const polys = plan.rooms.map((r) => offsetPolygon(r.points, r.wallThickness ?? 12))
      const b = polys.length ? bounds(polys) : { x0: 0, z0: 0, x1: 400, z1: 400 }
      const cx = M((b.x0 + b.x1) / 2)
      const cz = M((b.z0 + b.z1) / 2)
      const span = Math.max(M(b.x1 - b.x0), M(b.z1 - b.z0), 2) * Math.max(1, 1.15 / aspect) * 0.9
      camera.position.set(cx + span * 0.75, span * 1.0 + 1, cz + span * 1.05)
      if (controls) {
        controls.target.set(cx, 0.5, cz)
        controls.update()
      }
    }
    go()
    window.addEventListener('plan:fit3d', go)
    return () => window.removeEventListener('plan:fit3d', go)
    // nur beim Start, beim Variantenwechsel und wenn der erste Raum gezeichnet wird
  }, [camera, controls, hasRooms, plan.id, aspect > 1])
  return null
}

function Content() {
  const plan = useActivePlan()
  const showClearance = useStore((s) => s.showClearance)
  const dragging = useStore((s) => s.dragging)
  const issues = useMemo(() => checkPlan(plan.fixtures, plan.rooms), [plan.fixtures, plan.rooms])
  const errIds = useMemo(() => new Set(issues.filter((i) => i.level === 'error').flatMap((i) => i.ids)), [issues])
  const warnIds = useMemo(() => new Set(issues.filter((i) => i.level === 'warn').map((i) => i.ids[0])), [issues])
  const b = plan.rooms.length ? bounds(plan.rooms.map((r) => r.points)) : { x0: 0, x1: 400, z0: 0, z1: 400 }

  return (
    <>
      <OrbitControls makeDefault enabled={!dragging} maxPolarAngle={Math.PI / 2 - 0.02} minDistance={0.5} maxDistance={40} />
      <CameraRig />
      <hemisphereLight args={['#ffffff', '#b9b2a6', 1.1]} />
      <directionalLight position={[3, 8, 4]} intensity={1.5} />
      <pointLight position={[M((b.x0 + b.x1) / 2), 2.3, M((b.z0 + b.z1) / 2)]} intensity={2} distance={12} />
      <gridHelper args={[60, 60, '#d5dae0', '#e4e8ec']} position={[M(b.x0) + 10, -0.003, M(b.z0) + 10]} raycast={() => null} />
      <Rooms />
      {showClearance &&
        plan.fixtures.map((f) => {
          const c = clearancePoly(f)
          return c ? <Polygon key={'c' + f.id} pts={c} y={M(baseLevel(f, plan.rooms)) + 0.004} color={warnIds.has(f.id) ? '#f0a020' : '#3bb273'} opacity={0.22} /> : null
        })}
      {plan.fixtures.map((f) => (
        <Fixture key={f.id} f={f} rooms={plan.rooms} error={errIds.has(f.id)} />
      ))}
      {plan.connections.map((c) => (
        <Connection key={c.id} c={c} rooms={plan.rooms} />
      ))}
      <DragPlane />
    </>
  )
}

export default function Scene() {
  const select = useStore((s) => s.select)
  return (
    <>
    <Canvas camera={{ fov: 50, near: 0.05, far: 200, position: [5, 5, 6] }} gl={{ preserveDrawingBuffer: true, antialias: true }} onPointerMissed={() => select(null)}>
      <color attach="background" args={['#eef1f4']} />
      <Content />
      <LabelSync />
    </Canvas>
    <Labels3D />
    </>
  )
}
