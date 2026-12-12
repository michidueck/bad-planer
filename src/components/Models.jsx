import { RoundedBox } from '@react-three/drei'

// Alle Modelle in Metern, Ursprung = Mitte der Grundfläche auf dem Boden (bzw. Unterkante bei elev),
// Rückseite bei -d/2 (Wand), Vorderseite bei +d/2.

const Ceramic = (p) => <meshStandardMaterial roughness={0.15} metalness={0.02} {...p} />
const Chrome = () => <meshStandardMaterial color="#c9cfd4" roughness={0.25} metalness={0.35} />

function WC({ w, d, h, elev, color }) {
  return (
    <group>
      <RoundedBox args={[w, h * 0.45, d]} radius={0.04} position={[0, elev + h * 0.78, 0]}>
        <Ceramic color={color} />
      </RoundedBox>
      <RoundedBox args={[w * 0.95, 0.025, d * 0.92]} radius={0.01} position={[0, elev + h + 0.015, 0.01]}>
        <Ceramic color={color} />
      </RoundedBox>
      <mesh position={[0, elev + h * 0.35, -d / 2 + 0.08]}>
        <boxGeometry args={[w * 0.5, h * 0.5, 0.16]} />
        <Ceramic color={color} />
      </mesh>
      {/* Drückerplatte an der Vorwand */}
      <mesh position={[0, 1.0, -d / 2 + 0.005]}>
        <boxGeometry args={[0.25, 0.16, 0.01]} />
        <Chrome />
      </mesh>
    </group>
  )
}

function Sink({ w, d, h, elev, color, double }) {
  const bowls = double ? [-w / 4, w / 4] : [0]
  return (
    <group>
      <RoundedBox args={[w, h, d]} radius={0.03} position={[0, elev + h / 2, 0]}>
        <Ceramic color={color} />
      </RoundedBox>
      {bowls.map((x) => (
        <group key={x}>
          <mesh position={[x, elev + h + 0.001, 0.03]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[Math.min(w / bowls.length, d) * 0.32, 32]} />
            <meshStandardMaterial color="#dde3e6" roughness={0.2} />
          </mesh>
          <mesh position={[x, elev + h + 0.08, -d / 2 + 0.07]}>
            <cylinderGeometry args={[0.015, 0.02, 0.16, 16]} />
            <Chrome />
          </mesh>
          <mesh position={[x, elev + h + 0.155, -d / 2 + 0.11]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.012, 0.012, 0.1, 12]} />
            <Chrome />
          </mesh>
        </group>
      ))}
    </group>
  )
}

function Shower({ w, d, h, color }) {
  return (
    <group>
      <mesh position={[0, 0.006, 0]}>
        <boxGeometry args={[w, 0.012, d]} />
        <meshStandardMaterial color={color} roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.013, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[w * 0.6, 0.05]} />
        <Chrome />
      </mesh>
      {/* Glaswand vorne (halb offen) und seitlich */}
      <mesh position={[w / 4, h / 2, d / 2 - 0.01]}>
        <boxGeometry args={[w / 2, h, 0.008]} />
        <meshPhysicalMaterial color="#cfe8f0" transparent opacity={0.25} roughness={0.05} />
      </mesh>
      <mesh position={[w / 2 - 0.01, h / 2, 0]}>
        <boxGeometry args={[0.008, h, d]} />
        <meshPhysicalMaterial color="#cfe8f0" transparent opacity={0.25} roughness={0.05} />
      </mesh>
      {/* Brausestange und Kopfbrause */}
      <mesh position={[-w / 4, 1.1, -d / 2 + 0.03]}>
        <cylinderGeometry args={[0.01, 0.01, 1.2, 12]} />
        <Chrome />
      </mesh>
      <mesh position={[0, 2.0, -d / 2 + 0.2]}>
        <cylinderGeometry args={[0.12, 0.12, 0.01, 32]} />
        <Chrome />
      </mesh>
    </group>
  )
}

function Bathtub({ w, d, h, color }) {
  return (
    <group>
      <RoundedBox args={[w, h, d]} radius={0.03} position={[0, h / 2, 0]}>
        <Ceramic color={color} />
      </RoundedBox>
      <RoundedBox args={[w - 0.12, 0.02, d - 0.12]} radius={0.008} position={[0, h + 0.001, 0]}>
        <meshStandardMaterial color="#e3ecf0" roughness={0.1} />
      </RoundedBox>
      <mesh position={[-w / 2 + 0.2, h + 0.06, -d / 2 + 0.04]}>
        <cylinderGeometry args={[0.015, 0.015, 0.12, 12]} />
        <Chrome />
      </mesh>
    </group>
  )
}

function Cabinet({ w, d, h, elev, color, doors = 1 }) {
  return (
    <group>
      <mesh position={[0, elev + h / 2, 0]}>
        <boxGeometry args={[w, h, d]} />
        <meshStandardMaterial color={color} roughness={0.7} />
      </mesh>
      {Array.from({ length: doors }).map((_, i) => (
        <mesh key={i} position={[-w / 2 + (w / doors) * (i + 0.5) + (i === 0 ? w / doors / 3 : -w / doors / 3) * (doors > 1 ? 1 : 0), elev + h * 0.75, d / 2 + 0.006]}>
          <boxGeometry args={[0.012, Math.min(0.12, h * 0.3), 0.012]} />
          <Chrome />
        </mesh>
      ))}
      {doors > 1 && (
        <mesh position={[0, elev + h / 2, d / 2 + 0.001]}>
          <boxGeometry args={[0.003, h * 0.98, 0.002]} />
          <meshStandardMaterial color="#333" />
        </mesh>
      )}
    </group>
  )
}

function Washer({ w, d, h, color }) {
  return (
    <group>
      <RoundedBox args={[w, h, d]} radius={0.015} position={[0, h / 2, 0]}>
        <meshStandardMaterial color={color} roughness={0.4} />
      </RoundedBox>
      <mesh position={[0, h * 0.45, d / 2 + 0.005]}>
        <torusGeometry args={[w * 0.27, 0.02, 12, 40]} />
        <Chrome />
      </mesh>
      <mesh position={[0, h * 0.45, d / 2 + 0.002]}>
        <circleGeometry args={[w * 0.26, 40]} />
        <meshStandardMaterial color="#38464d" roughness={0.1} />
      </mesh>
    </group>
  )
}

function Radiator({ w, d, h, elev, color }) {
  const bars = Math.max(4, Math.round(h / 0.08))
  return (
    <group>
      {[-w / 2 + 0.02, w / 2 - 0.02].map((x) => (
        <mesh key={x} position={[x, elev + h / 2, 0]}>
          <boxGeometry args={[0.03, h, d * 0.5]} />
          <meshStandardMaterial color={color} roughness={0.3} />
        </mesh>
      ))}
      {Array.from({ length: bars }).map((_, i) => (
        <mesh key={i} position={[0, elev + 0.03 + (i * (h - 0.06)) / (bars - 1), 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.011, 0.011, w, 10]} />
          <meshStandardMaterial color={color} roughness={0.3} />
        </mesh>
      ))}
    </group>
  )
}

function Mirror({ w, d, h, elev, color }) {
  return (
    <group>
      <mesh position={[0, elev + h / 2, 0]}>
        <boxGeometry args={[w, h, d]} />
        <meshStandardMaterial color="#cfd3d6" roughness={0.4} />
      </mesh>
      <mesh position={[0, elev + h / 2, d / 2 + 0.001]}>
        <planeGeometry args={[w * 0.95, h * 0.95]} />
        <meshStandardMaterial color={color} roughness={0.05} metalness={0.3} />
      </mesh>
    </group>
  )
}

function Door({ w, d, h, color, hinge }) {
  return (
    <group>
      <mesh position={[0, h / 2, 0]}>
        <boxGeometry args={[w, h, d]} />
        <meshStandardMaterial color={color} roughness={0.6} />
      </mesh>
      <mesh position={[(hinge === 'right' ? -1 : 1) * (w / 2 - 0.08), 1.05, d / 2 + 0.03]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.01, 0.01, 0.12, 10]} />
        <Chrome />
      </mesh>
    </group>
  )
}

function Window({ w, d, h, elev, color }) {
  return (
    <group>
      <mesh position={[0, elev + h / 2, 0]}>
        <boxGeometry args={[w, h, d]} />
        <meshStandardMaterial color="#f5f5f5" roughness={0.5} />
      </mesh>
      <mesh position={[0, elev + h / 2, d / 2 + 0.001]}>
        <planeGeometry args={[w * 0.86, h * 0.86]} />
        <meshStandardMaterial color={color} roughness={0.05} metalness={0.2} emissive={color} emissiveIntensity={0.35} />
      </mesh>
    </group>
  )
}


const Wood = (p) => <meshStandardMaterial roughness={0.65} {...p} />
const Fabric = (p) => <meshStandardMaterial roughness={0.95} {...p} />

function Table({ w, d, h, color, legs = true }) {
  const t = 0.03
  return (
    <group>
      <mesh position={[0, h - t / 2, 0]}>
        <boxGeometry args={[w, t, d]} />
        <Wood color={color} />
      </mesh>
      {legs &&
        [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ].map(([a, b], i) => (
          <mesh key={i} position={[a * (w / 2 - 0.04), (h - t) / 2, b * (d / 2 - 0.04)]}>
            <boxGeometry args={[0.04, h - t, 0.04]} />
            <Wood color={color} />
          </mesh>
        ))}
    </group>
  )
}

function Chair({ w, d, h, color }) {
  const seat = Math.min(0.46, h * 0.5)
  return (
    <group>
      <Table w={w} d={d} h={seat} color={color} />
      <mesh position={[0, seat + (h - seat) / 2, -d / 2 + 0.03]}>
        <boxGeometry args={[w, h - seat, 0.04]} />
        <Wood color={color} />
      </mesh>
    </group>
  )
}

function Sofa({ w, d, h, color }) {
  const arm = Math.min(0.2, w * 0.15)
  const seatH = 0.42
  return (
    <group>
      <RoundedBox args={[w, seatH, d]} radius={0.04} position={[0, seatH / 2, 0]}>
        <Fabric color={color} />
      </RoundedBox>
      <RoundedBox args={[w, h - seatH + 0.1, d * 0.25]} radius={0.05} position={[0, h - (h - seatH + 0.1) / 2, -d / 2 + (d * 0.25) / 2]}>
        <Fabric color={color} />
      </RoundedBox>
      {[-1, 1].map((k) => (
        <RoundedBox key={k} args={[arm, 0.62, d]} radius={0.05} position={[k * (w / 2 - arm / 2), 0.31, 0]}>
          <Fabric color={color} />
        </RoundedBox>
      ))}
    </group>
  )
}

function Bed({ w, d, h, color }) {
  const pillows = w > 1.4 ? [-w / 4, w / 4] : [0]
  return (
    <group>
      <mesh position={[0, 0.15, 0]}>
        <boxGeometry args={[w, 0.3, d]} />
        <Wood color="#8d7b67" />
      </mesh>
      <RoundedBox args={[w - 0.06, h - 0.28, d - 0.08]} radius={0.04} position={[0, 0.28 + (h - 0.28) / 2, 0.02]}>
        <Fabric color={color} />
      </RoundedBox>
      <mesh position={[0, 0.55, -d / 2 + 0.03]}>
        <boxGeometry args={[w, 1.1, 0.06]} />
        <Wood color="#8d7b67" />
      </mesh>
      {pillows.map((x) => (
        <RoundedBox key={x} args={[Math.min(0.7, w - 0.16), 0.12, 0.38]} radius={0.05} position={[x, h + 0.04, -d / 2 + 0.3]}>
          <Fabric color="#ffffff" />
        </RoundedBox>
      ))}
    </group>
  )
}

function Shelf({ w, d, h, color }) {
  const n = Math.max(2, Math.round(h / 0.38))
  return (
    <group>
      {[-1, 1].map((k) => (
        <mesh key={k} position={[k * (w / 2 - 0.01), h / 2, 0]}>
          <boxGeometry args={[0.02, h, d]} />
          <Wood color={color} />
        </mesh>
      ))}
      {Array.from({ length: n + 1 }).map((_, i) => (
        <mesh key={i} position={[0, 0.01 + (i * (h - 0.02)) / n, 0]}>
          <boxGeometry args={[w, 0.02, d]} />
          <Wood color={color} />
        </mesh>
      ))}
    </group>
  )
}

function KitchenBase({ w, d, h, color, kind }) {
  const top = 0.04
  return (
    <group>
      <Cabinet w={w} d={d - 0.02} h={h - top - 0.1} elev={0.1} color={color} doors={w > 0.7 ? 2 : 1} />
      <mesh position={[0, 0.05, 0.03]}>
        <boxGeometry args={[w, 0.1, d - 0.08]} />
        <meshStandardMaterial color="#333" />
      </mesh>
      <mesh position={[0, h - top / 2, 0.01]}>
        <boxGeometry args={[w, top, d + 0.02]} />
        <meshStandardMaterial color="#6b6359" roughness={0.5} />
      </mesh>
      {kind === 'hob' && (
        <mesh position={[0, h + 0.003, 0.02]}>
          <boxGeometry args={[w * 0.9, 0.006, d * 0.85]} />
          <meshStandardMaterial color="#111" roughness={0.1} />
        </mesh>
      )}
      {kind === 'sink' && (
        <>
          <mesh position={[0, h + 0.002, 0.03]}>
            <boxGeometry args={[w * 0.6, 0.004, d * 0.6]} />
            <meshStandardMaterial color="#c9cfd4" roughness={0.25} metalness={0.4} />
          </mesh>
          <mesh position={[0, h + 0.12, -d / 2 + 0.08]}>
            <cylinderGeometry args={[0.015, 0.02, 0.24, 12]} />
            <Chrome />
          </mesh>
        </>
      )}
    </group>
  )
}

function Fridge({ w, d, h, color }) {
  return (
    <group>
      <RoundedBox args={[w, h, d]} radius={0.015} position={[0, h / 2, 0]}>
        <meshStandardMaterial color={color} roughness={0.35} />
      </RoundedBox>
      <mesh position={[0, h * 0.62, d / 2 + 0.002]}>
        <boxGeometry args={[w * 0.98, 0.006, 0.004]} />
        <meshStandardMaterial color="#999" />
      </mesh>
      <mesh position={[w / 2 - 0.06, h * 0.75, d / 2 + 0.02]}>
        <boxGeometry args={[0.02, 0.3, 0.03]} />
        <Chrome />
      </mesh>
    </group>
  )
}

function Rug({ w, d, color }) {
  return (
    <mesh position={[0, 0.006, 0]}>
      <boxGeometry args={[w, 0.012, d]} />
      <Fabric color={color} />
    </mesh>
  )
}

function Heater({ w, d, h, elev, color }) {
  return (
    <group>
      <mesh position={[0, elev + h / 2, 0]}>
        <boxGeometry args={[w, h, d * 0.8]} />
        <meshStandardMaterial color={color} roughness={0.3} />
      </mesh>
      {Array.from({ length: Math.max(3, Math.round(w / 0.05)) }).map((_, i, arr) => (
        <mesh key={i} position={[-w / 2 + ((i + 0.5) * w) / arr.length, elev + h / 2, d * 0.4 + 0.001]}>
          <boxGeometry args={[0.004, h * 0.96, 0.002]} />
          <meshStandardMaterial color="#d5d5d5" />
        </mesh>
      ))}
    </group>
  )
}

function Box({ w, d, h, elev, color }) {
  return (
    <mesh position={[0, elev + h / 2, 0]}>
      <boxGeometry args={[w, h, d]} />
      <meshStandardMaterial color={color} roughness={0.8} />
    </mesh>
  )
}

export default function Model({ f }) {
  const p = { w: f.w / 100, d: f.d / 100, h: f.h / 100, elev: f.elev / 100, color: f.color }
  switch (f.type) {
    case 'wc':
      return <WC {...p} />
    case 'sink':
      return <Sink {...p} />
    case 'doublesink':
      return <Sink {...p} double />
    case 'shower':
      return <Shower {...p} />
    case 'bathtub':
      return <Bathtub {...p} />
    case 'vanity':
      return <Cabinet {...p} doors={p.w > 0.7 ? 2 : 1} />
    case 'tallcab':
      return <Cabinet {...p} />
    case 'washer':
      return <Washer {...p} />
    case 'radiator':
      return <Radiator {...p} />
    case 'mirror':
      return <Mirror {...p} />
    case 'door':
      return <Door {...p} hinge={f.hinge} />
    case 'window':
      return <Window {...p} />
    case 'table':
    case 'desk':
    case 'coffeetable':
      return <Table {...p} />
    case 'chair':
      return <Chair {...p} />
    case 'sofa':
    case 'armchair':
      return <Sofa {...p} />
    case 'bed':
      return <Bed {...p} />
    case 'shelf':
      return <Shelf {...p} />
    case 'rug':
      return <Rug {...p} />
    case 'kitchen_base':
    case 'dishwasher':
      return <KitchenBase {...p} />
    case 'kitchen_sink':
      return <KitchenBase {...p} kind="sink" />
    case 'hob':
      return <KitchenBase {...p} kind="hob" />
    case 'fridge':
      return <Fridge {...p} />
    case 'kitchen_wall':
    case 'nightstand':
    case 'dresser':
    case 'tvboard':
      return <Cabinet {...p} doors={p.w > 0.7 ? 2 : 1} />
    case 'wardrobe':
      return <Cabinet {...p} doors={2} />
    case 'heater':
      return <Heater {...p} />
    case 'prewall':
    case 'box':
      return <Box {...p} />
    default:
      return (
        <mesh position={[0, p.elev + p.h / 2, 0]}>
          <boxGeometry args={[p.w, p.h, p.d]} />
          <meshStandardMaterial color={p.color} />
        </mesh>
      )
  }
}
