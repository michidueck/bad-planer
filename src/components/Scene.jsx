import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { Canvas, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { useStore, useActiveVariant } from '../store'
import { clearanceRect, footprint, checkPlan } from '../geometry'
import Room from './Room'
import Model from './Models'

const M = (cm) => cm / 100
const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
const drag = { id: null, offX: 0, offZ: 0 }

function hitFloor(ray) {
  const p = new THREE.Vector3()
  return ray.intersectPlane(floorPlane, p) ? p : null
}

// Beschriftung als Sprite (Canvas-Textur), damit keine DOM-Elemente in der Szene hängen.
function Label({ text, selected, position }) {
  const { tex, aspect } = useMemo(() => {
    const c = document.createElement('canvas')
    const g = c.getContext('2d')
    const font = '500 36px system-ui, sans-serif'
    g.font = font
    const w = Math.ceil(g.measureText(text).width) + 28
    c.width = w
    c.height = 56
    g.font = font
    g.fillStyle = selected ? '#2f7cf6' : 'rgba(255,255,255,0.92)'
    g.strokeStyle = selected ? '#2f7cf6' : '#d5d9de'
    g.lineWidth = 2
    g.beginPath()
    g.roundRect(1, 1, w - 2, 54, 10)
    g.fill()
    g.stroke()
    g.fillStyle = selected ? '#fff' : '#333'
    g.textBaseline = 'middle'
    g.fillText(text, 14, 29)
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    return { tex: t, aspect: w / 56 }
  }, [text, selected])
  useEffect(() => () => tex.dispose(), [tex])
  const h = 0.11
  return (
    <sprite position={position} scale={[h * aspect, h, 1]} raycast={() => null} renderOrder={10}>
      <spriteMaterial map={tex} depthTest={false} transparent toneMapped={false} />
    </sprite>
  )
}

function Fixture({ f, issueIds }) {
  const selectedId = useStore((s) => s.selectedId)
  const select = useStore((s) => s.select)
  const setDragging = useStore((s) => s.setDragging)
  const showLabels = useStore((s) => s.showLabels)
  const selected = selectedId === f.id
  const fp = footprint(f)
  const hasIssue = issueIds.has(f.id)

  const onDown = (e) => {
    e.stopPropagation()
    select(f.id)
    const p = hitFloor(e.ray)
    if (!p) return
    drag.id = f.id
    drag.offX = f.x - p.x * 100
    drag.offZ = f.z - p.z * 100
    setDragging(true)
  }

  return (
    <group>
      <group position={[M(f.x), 0, M(f.z)]} rotation={[0, (f.rot * Math.PI) / 2, 0]} onPointerDown={onDown}>
        <Model f={f} />
      </group>
      {(selected || hasIssue) && (
        <mesh position={[M((fp.x0 + fp.x1) / 2), 0.006, M((fp.z0 + fp.z1) / 2)]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
          <planeGeometry args={[M(fp.x1 - fp.x0), M(fp.z1 - fp.z0)]} />
          <meshBasicMaterial color={hasIssue ? '#e0453a' : '#2f7cf6'} transparent opacity={0.35} depthWrite={false} />
        </mesh>
      )}
      {(showLabels || selected) && (
        <Label text={f.name} selected={selected} position={[M(f.x), M(f.elev + f.h) + 0.14, M(f.z)]} />
      )}
    </group>
  )
}

function ClearanceZone({ f, bad }) {
  const r = clearanceRect(f)
  if (!r) return null
  return (
    <mesh position={[M((r.x0 + r.x1) / 2), 0.004, M((r.z0 + r.z1) / 2)]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
      <planeGeometry args={[M(r.x1 - r.x0), M(r.z1 - r.z0)]} />
      <meshBasicMaterial color={bad ? '#f0a020' : '#3bb273'} transparent opacity={0.22} depthWrite={false} />
    </mesh>
  )
}

function DragPlane() {
  const dragging = useStore((s) => s.dragging)
  const moveFixture = useStore((s) => s.moveFixture)
  const setDragging = useStore((s) => s.setDragging)
  useEffect(() => {
    const up = () => {
      drag.id = null
      setDragging(false)
    }
    window.addEventListener('pointerup', up)
    return () => window.removeEventListener('pointerup', up)
  }, [setDragging])
  return (
    <mesh
      rotation={[-Math.PI / 2, 0, 0]}
      position={[0, -0.001, 0]}
      onPointerMove={(e) => {
        if (!dragging || !drag.id) return
        const p = hitFloor(e.ray)
        if (p) moveFixture(drag.id, p.x * 100 + drag.offX, p.z * 100 + drag.offZ)
      }}
    >
      <planeGeometry args={[200, 200]} />
      <meshBasicMaterial transparent opacity={0} depthWrite={false} />
    </mesh>
  )
}

function CameraRig() {
  const view = useStore((s) => s.view)
  const room = useStore((s) => s.room)
  const { camera, controls } = useThree()
  const first = useRef(true)
  useEffect(() => {
    const cx = M(room.width / 2)
    const cz = M(room.length / 2)
    const span = Math.max(M(room.width), M(room.length))
    if (view === 'top') {
      camera.position.set(cx, span * 1.9 + 1, cz + 0.001)
    } else if (view === 'inside') {
      camera.position.set(cx * 0.4, 1.6, M(room.length) * 0.85)
    } else {
      camera.position.set(cx + span * 1.1, span * 1.2 + 1, cz + span * 1.3)
    }
    if (controls) {
      controls.target.set(view === 'inside' ? cx * 1.2 : cx, view === 'inside' ? 1.1 : 0.6, view === 'inside' ? cz * 0.4 : cz)
      controls.update()
    }
    first.current = false
  }, [view, room.width, room.length, camera, controls])
  return null
}

function Content() {
  const variant = useActiveVariant()
  const room = useStore((s) => s.room)
  const showClearance = useStore((s) => s.showClearance)
  const dragging = useStore((s) => s.dragging)
  const issues = useMemo(() => checkPlan(variant.fixtures, room), [variant.fixtures, room])
  const issueIds = useMemo(() => new Set(issues.filter((i) => i.level === 'error').flatMap((i) => i.ids)), [issues])
  const warnIds = useMemo(() => new Set(issues.filter((i) => i.level === 'warn').map((i) => i.ids[0])), [issues])

  return (
    <>
      <OrbitControls makeDefault enabled={!dragging} maxPolarAngle={Math.PI / 2 - 0.02} minDistance={0.5} maxDistance={20} />
      <CameraRig />
      <hemisphereLight args={['#ffffff', '#b9b2a6', 1.1]} />
      <directionalLight position={[3, 6, 4]} intensity={1.6} />
      <pointLight position={[M(room.width / 2), M(room.height) - 0.2, M(room.length / 2)]} intensity={2} distance={8} />
      <Room />
      {showClearance && variant.fixtures.map((f) => <ClearanceZone key={'c' + f.id} f={f} bad={warnIds.has(f.id)} />)}
      {variant.fixtures.map((f) => (
        <Fixture key={f.id} f={f} issueIds={issueIds} />
      ))}
      <DragPlane />
    </>
  )
}

export default function Scene() {
  const select = useStore((s) => s.select)
  return (
    <Canvas
      camera={{ fov: 50, near: 0.05, far: 100, position: [5, 5, 6] }}
      gl={{ preserveDrawingBuffer: true, antialias: true }}
      onPointerMissed={() => select(null)}
    >
      <color attach="background" args={['#eef1f4']} />
      <Content />
    </Canvas>
  )
}
