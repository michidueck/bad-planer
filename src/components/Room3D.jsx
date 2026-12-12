import * as THREE from 'three'
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useStore, useActivePlan } from '../store'
import { offsetPolygon, wallInfo, pointInPolygon, centroid } from '../geometry'
import { wallTileGeometry } from '../calc'
import { useTileTexture, planeMeters } from '../textures'

const M = (cm) => cm / 100

// Shape in der XY-Ebene (x, -z); Mesh wird mit rotation.x = -90° auf den Boden gelegt.
function shapeOf(pts, holes = []) {
  const s = new THREE.Shape(pts.map((p) => new THREE.Vector2(M(p.x), -M(p.z))))
  for (const h of holes) s.holes.push(new THREE.Path(h.map((p) => new THREE.Vector2(M(p.x), -M(p.z)))))
  return s
}

function Slab({ pts, holes, y, thickness, color, roughness = 0.9, onPointerDown }) {
  const geo = useMemo(() => new THREE.ExtrudeGeometry(shapeOf(pts, holes), { depth: Math.max(0.0005, M(thickness)), bevelEnabled: false }), [pts, holes, thickness])
  return (
    <mesh geometry={geo} rotation={[-Math.PI / 2, 0, 0]} position={[0, M(y), 0]} onPointerDown={onPointerDown}>
      <meshStandardMaterial color={color} roughness={roughness} />
    </mesh>
  )
}

function TileFloor({ area, tile, y }) {
  const tex = useTileTexture(tile)
  const geo = useMemo(() => new THREE.ShapeGeometry(shapeOf(area.points)), [area.points])
  const sel = useStore((s) => s.selected?.kind === 'tile' && s.selected.id === area.id)
  const select = useStore((s) => s.select)
  return (
    <mesh
      geometry={geo}
      rotation={[-Math.PI / 2, 0, 0]}
      position={[0, M(y) + 0.002, 0]}
      onPointerDown={(e) => {
        if (useStore.getState().tool !== 'select') return
        e.stopPropagation()
        select({ kind: 'tile', id: area.id })
      }}
    >
      <meshStandardMaterial map={tex} roughness={0.4} emissive={sel ? '#2f7cf6' : '#000'} emissiveIntensity={sel ? 0.25 : 0} />
    </mesh>
  )
}

function WallTiles({ area, tile, room, level }) {
  const plan = useActivePlan()
  const tex = useTileTexture(tile)
  const sel = useStore((s) => s.selected?.kind === 'tile' && s.selected.id === area.id)
  const select = useStore((s) => s.select)
  const g = wallTileGeometry(area, plan.rooms, plan.fixtures)
  const geo = useMemo(() => (g ? planeMeters(M(g.to - g.from), M(g.top - g.bottom)) : null), [g?.to, g?.from, g?.top, g?.bottom])
  if (!g || !geo || g.to - g.from <= 0 || g.top - g.bottom <= 0) return null
  const w = g.wall
  const mid = (g.from + g.to) / 2
  const pos = [M(w.p.x + w.u.x * mid + w.n.x * 0.25), M(level + (g.bottom + g.top) / 2), M(w.p.z + w.u.z * mid + w.n.z * 0.25)]
  const rotY = Math.atan2(w.n.x, w.n.z)
  return (
    <mesh
      geometry={geo}
      position={pos}
      rotation={[0, rotY, 0]}
      onPointerDown={(e) => {
        if (useStore.getState().tool !== 'select') return
        e.stopPropagation()
        select({ kind: 'tile', id: area.id })
      }}
    >
      <meshStandardMaterial map={tex} roughness={0.35} emissive={sel ? '#2f7cf6' : '#000'} emissiveIntensity={sel ? 0.25 : 0} />
    </mesh>
  )
}

// Eine Wand als Gehrungs-Stück zwischen Innen- und Außenkontur.
function WallPiece({ room, i, outer, height, children }) {
  const ref = useRef()
  const wallMode = useStore((s) => s.wallMode)
  const w = wallInfo(room.points, i)
  const N = room.points.length
  const geo = useMemo(() => {
    const quad = [room.points[i], room.points[(i + 1) % N], outer[(i + 1) % N], outer[i]]
    return new THREE.ExtrudeGeometry(shapeOf(quad), { depth: M(height), bevelEnabled: false })
  }, [room.points, outer, i, N, height])
  useFrame(({ camera }) => {
    if (!ref.current) return
    if (wallMode !== 'auto') {
      ref.current.visible = true
      return
    }
    // Wände ausblenden, wenn die Kamera außen davor steht
    const s = (camera.position.x * 100 - w.p.x) * w.n.x + (camera.position.z * 100 - w.p.z) * w.n.z
    ref.current.visible = s > -1
  })
  const select = useStore((s) => s.select)
  return (
    <group ref={ref}>
      <mesh
        geometry={geo}
        rotation={[-Math.PI / 2, 0, 0]}
        onPointerDown={(e) => {
          if (useStore.getState().tool !== 'select' || useStore.getState().dragging) return
          e.stopPropagation()
          select({ kind: 'room', id: room.id })
        }}
      >
        <meshStandardMaterial color={room.wallColor || '#f3f1ec'} roughness={0.95} />
      </mesh>
      {children}
    </group>
  )
}

function RoomBody({ room, plan }) {
  const wallMode = useStore((s) => s.wallMode)
  const outer = useMemo(() => offsetPolygon(room.points, room.wallThickness ?? 12), [room.points, room.wallThickness])
  const zones = plan.screedZones.filter((z) => z.roomId === room.id && pointInPolygon(centroid(z.points), room.points))
  const holes = useMemo(() => zones.map((z) => z.points), [zones.map((z) => z.id + JSON.stringify(z.points)).join('|')])
  const level = (room.screed || 0) + (room.covering || 0)
  const height = wallMode === 'low' ? Math.min(room.height, 100) : room.height
  const tileById = Object.fromEntries(plan.tileTypes.map((t) => [t.id, t]))
  const select = useStore((s) => s.select)
  const pickRoom = (e) => {
    if (useStore.getState().tool !== 'select') return
    e.stopPropagation()
    select({ kind: 'room', id: room.id })
  }
  const pickZone = (id) => (e) => {
    if (useStore.getState().tool !== 'select') return
    e.stopPropagation()
    select({ kind: 'screed', id })
  }
  return (
    <group>
      {/* Bodenaufbau: Estrich (grau) + Belag */}
      <Slab pts={room.points} holes={holes} y={0} thickness={room.screed || 0.05} color="#b3ada3" onPointerDown={pickRoom} />
      <Slab pts={room.points} holes={holes} y={room.screed || 0} thickness={room.covering || 0.05} color={room.floorColor || '#e4ded4'} onPointerDown={pickRoom} />
      {zones.map((z) => (
        <group key={z.id}>
          <Slab pts={z.points} y={0} thickness={z.thickness || 0.05} color="#a39a8a" onPointerDown={pickZone(z.id)} />
          <Slab pts={z.points} y={z.thickness || 0} thickness={room.covering || 0.05} color={room.floorColor || '#e4ded4'} onPointerDown={pickZone(z.id)} />
        </group>
      ))}
      {plan.tileAreas
        .filter((a) => a.kind === 'floor' && a.roomId === room.id)
        .map((a) => (
          <TileFloor key={a.id} area={a} tile={tileById[a.tileTypeId]} y={level} />
        ))}
      {room.points.map((_, i) => (
        <WallPiece key={i} room={room} i={i} outer={outer} height={height}>
          {plan.tileAreas
            .filter((a) => a.kind === 'wall' && a.roomId === room.id && a.edge === i)
            .map((a) => (
              <WallTiles key={a.id} area={{ ...a, top: Math.min(a.top, height - level) }} tile={tileById[a.tileTypeId]} room={room} level={level} />
            ))}
        </WallPiece>
      ))}
    </group>
  )
}

export default function Rooms() {
  const plan = useActivePlan()
  return (
    <group>
      {plan.rooms.map((r) => (
        <RoomBody key={r.id} room={r} plan={plan} />
      ))}
      {/* Tiles ohne Raum (frei gezeichnet) */}
      {plan.tileAreas
        .filter((a) => a.kind === 'floor' && !plan.rooms.some((r) => r.id === a.roomId))
        .map((a) => (
          <TileFloor key={a.id} area={a} tile={plan.tileTypes.find((t) => t.id === a.tileTypeId)} y={0} />
        ))}
    </group>
  )
}
