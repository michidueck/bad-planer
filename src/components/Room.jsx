import * as THREE from 'three'
import { useStore, useActiveVariant } from '../store'
import { useTileTexture, useImageTexture } from '../textures'

const M = (cm) => cm / 100

function Wall({ id, length, position, rotation }) {
  const room = useStore((s) => s.room)
  const images = useStore((s) => s.images)
  const photoId = useStore((s) => s.wallPhotos[id])
  const { materials } = useActiveVariant()
  const tileH = Math.min(materials.wall.height, room.height)
  const paintH = room.height - tileH
  const tileTex = useTileTexture(materials.wall.color, materials.wall.grout, materials.wall.size, length, Math.max(tileH, 1))
  const photo = images.find((i) => i.id === photoId)
  const photoTex = useImageTexture(photo?.dataUrl)

  return (
    <group position={position} rotation={rotation}>
      {photoTex ? (
        <mesh position={[0, M(room.height / 2), 0]}>
          <planeGeometry args={[M(length), M(room.height)]} />
          <meshStandardMaterial map={photoTex} roughness={0.9} />
        </mesh>
      ) : (
        <>
          {tileH > 0 && (
            <mesh position={[0, M(tileH / 2), 0]}>
              <planeGeometry args={[M(length), M(tileH)]} />
              <meshStandardMaterial map={tileTex} roughness={0.35} />
            </mesh>
          )}
          {paintH > 0 && (
            <mesh position={[0, M(tileH + paintH / 2), 0]}>
              <planeGeometry args={[M(length), M(paintH)]} />
              <meshStandardMaterial color={materials.paint.color} roughness={0.95} />
            </mesh>
          )}
        </>
      )}
    </group>
  )
}

function Underlay() {
  const underlay = useStore((s) => s.underlay)
  const img = useStore((s) => s.images.find((i) => i.id === s.underlay.imageId))
  const tex = useImageTexture(img?.dataUrl)
  if (!img || !tex) return null
  const aspect = img.height && img.width ? img.height / img.width : 1
  const w = underlay.widthCm
  const h = w * aspect
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[M(underlay.x + w / 2), 0.002, M(underlay.z + h / 2)]} raycast={() => null}>
      <planeGeometry args={[M(w), M(h)]} />
      <meshBasicMaterial map={tex} transparent opacity={underlay.opacity} depthWrite={false} />
    </mesh>
  )
}

export default function Room() {
  const room = useStore((s) => s.room)
  const { materials } = useActiveVariant()
  const floorTex = useTileTexture(materials.floor.color, materials.floor.grout, materials.floor.size, room.width, room.length)
  const W = room.width
  const L = room.length
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[M(W / 2), 0, M(L / 2)]} receiveShadow>
        <planeGeometry args={[M(W), M(L)]} />
        <meshStandardMaterial map={floorTex} roughness={0.5} />
      </mesh>
      <Underlay />
      {/* Wände zeigen nach innen – von außen betrachtet werden die vorderen Wände automatisch ausgeblendet */}
      <Wall id="n" length={W} position={[M(W / 2), 0, 0]} rotation={[0, 0, 0]} />
      <Wall id="s" length={W} position={[M(W / 2), 0, M(L)]} rotation={[0, Math.PI, 0]} />
      <Wall id="w" length={L} position={[0, 0, M(L / 2)]} rotation={[0, Math.PI / 2, 0]} />
      <Wall id="e" length={L} position={[M(W), 0, M(L / 2)]} rotation={[0, -Math.PI / 2, 0]} />
      {/* Bodenumriss */}
      <lineSegments position={[M(W / 2), 0.003, M(L / 2)]} rotation={[-Math.PI / 2, 0, 0]}>
        <edgesGeometry args={[new THREE.PlaneGeometry(M(W), M(L))]} />
        <lineBasicMaterial color="#555" />
      </lineSegments>
    </group>
  )
}
