import { useEffect, useMemo, useRef, useState } from 'react'
import { analyzeSketches, analyzePhotos, aiMode, getApiKey, setApiKey } from '../ai'
import { useStore, useActiveVariant } from '../store'
import { CATALOG } from '../catalog'
import { checkPlan } from '../geometry'

const eur = (n) => n.toLocaleString('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 })

function Num({ label, value, onChange, min = 0, max = 2000, step = 1, unit = 'cm' }) {
  return (
    <label className="field">
      <span>{label}</span>
      <div className="inp">
        <input type="number" value={value} min={min} max={max} step={step} onChange={(e) => onChange(Number(e.target.value))} />
        {unit && <em>{unit}</em>}
      </div>
    </label>
  )
}

function Color({ label, value, onChange }) {
  return (
    <label className="field">
      <span>{label}</span>
      <input type="color" value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  )
}

// Bilder verkleinern, damit sie in den Browser-Speicher passen.
function readImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = reject
    reader.onload = () => {
      const img = new Image()
      img.onerror = reject
      img.onload = () => {
        const max = 1600
        const scale = Math.min(1, max / Math.max(img.width, img.height))
        const c = document.createElement('canvas')
        c.width = Math.round(img.width * scale)
        c.height = Math.round(img.height * scale)
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
        resolve({ name: file.name, dataUrl: c.toDataURL('image/jpeg', 0.85), width: c.width, height: c.height })
      }
      img.src = reader.result
    }
    reader.readAsDataURL(file)
  })
}

const WALLS = [
  ['n', 'Wand oben (Nord)'],
  ['e', 'Wand rechts (Ost)'],
  ['s', 'Wand unten (Süd)'],
  ['w', 'Wand links (West)'],
]

function RoomSection() {
  const room = useStore((s) => s.room)
  const setRoom = useStore((s) => s.setRoom)
  return (
    <details open>
      <summary>Raum</summary>
      <div className="grid3">
        <Num label="Breite" value={room.width} onChange={(v) => setRoom({ width: Math.max(50, v) })} />
        <Num label="Länge" value={room.length} onChange={(v) => setRoom({ length: Math.max(50, v) })} />
        <Num label="Höhe" value={room.height} onChange={(v) => setRoom({ height: Math.max(150, v) })} />
      </div>
      <p className="hint">Fläche: {((room.width * room.length) / 10000).toFixed(2).replace('.', ',')} m²</p>
    </details>
  )
}

function ImageList({ kind }) {
  const all = useStore((s) => s.images)
  const images = all.filter((i) => (i.kind ?? 'photo') === kind)
  const removeImage = useStore((s) => s.removeImage)
  const setImageKind = useStore((s) => s.setImageKind)
  const underlay = useStore((s) => s.underlay)
  const setUnderlay = useStore((s) => s.setUnderlay)
  const wallPhotos = useStore((s) => s.wallPhotos)
  const setWallPhoto = useStore((s) => s.setWallPhoto)
  if (!images.length) return null
  return (
    <ul className="thumbs">
      {images.map((img) => (
        <li key={img.id}>
          <img src={img.dataUrl} alt={img.name} />
          <div className="thumbmeta">
            <span title={img.name}>{img.name}</span>
            <div className="row">
              {kind === 'sketch' ? (
                <button className={underlay.imageId === img.id ? 'on' : ''} onClick={() => setUnderlay({ imageId: underlay.imageId === img.id ? null : img.id })}>
                  Unterlegen
                </button>
              ) : (
                <select
                  value={Object.entries(wallPhotos).find(([, v]) => v === img.id)?.[0] ?? ''}
                  onChange={(e) => {
                    for (const [k, v] of Object.entries(wallPhotos)) if (v === img.id) setWallPhoto(k, null)
                    if (e.target.value) setWallPhoto(e.target.value, img.id)
                  }}
                >
                  <option value="">An Wand…</option>
                  {WALLS.map(([k, n]) => (
                    <option key={k} value={k}>
                      {n}
                    </option>
                  ))}
                </select>
              )}
              <button title={kind === 'sketch' ? 'Ist eigentlich ein Foto' : 'Ist eigentlich eine Skizze'} onClick={() => setImageKind(img.id, kind === 'sketch' ? 'photo' : 'sketch')}>
                {kind === 'sketch' ? '→ Fotos' : '→ Skizzen'}
              </button>
              <button className="danger" title="Entfernen" onClick={() => removeImage(img.id)}>
                ✕
              </button>
            </div>
          </div>
        </li>
      ))}
    </ul>
  )
}

function DropZone({ kind, onFiles, children }) {
  const input = useRef()
  return (
    <div
      className="drop"
      onClick={() => input.current.click()}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        onFiles(e.dataTransfer.files, kind)
      }}
    >
      {children}
      <input ref={input} type="file" accept="image/*" multiple hidden data-kind={kind} onChange={(e) => onFiles(e.target.files, kind)} />
    </div>
  )
}

function Status({ st, onStop, onRun, runLabel, canRun }) {
  return (
    <div className={'ai ' + st.state}>
      {st.state === 'running' ? (
        <div className="row">
          <span className="spinner" /> <span className="aitext">{st.text}</span>
          <button onClick={onStop}>Stopp</button>
        </div>
      ) : (
        <>
          {st.text && <p className="aitext">{st.text}</p>}
          {st.notes && <p className="hint">Hinweis von Claude: {st.notes}</p>}
          {canRun && <button onClick={onRun}>{runLabel}</button>}
        </>
      )}
    </div>
  )
}

function UploadSection() {
  const addImage = useStore((s) => s.addImage)
  const underlay = useStore((s) => s.underlay)
  const setUnderlay = useStore((s) => s.setUnderlay)
  const room = useStore((s) => s.room)
  const autoDetect = useStore((s) => s.autoDetect)
  const toggle = useStore((s) => s.toggle)
  const ai = useStore((s) => s.ai)
  const nSketch = useStore((s) => s.images.filter((i) => i.kind === 'sketch').length)
  const nPhoto = useStore((s) => s.images.filter((i) => (i.kind ?? 'photo') === 'photo').length)
  const detect = useDetect()
  const [mode, setMode] = useState(undefined)
  const [key, setKey] = useState(getApiKey())
  useEffect(() => {
    let live = true
    aiMode().then((m) => live && setMode(m))
    return () => {
      live = false
    }
  }, [key])

  const onFiles = async (files, kind) => {
    let added = 0
    for (const f of files) {
      if (!f.type.startsWith('image/')) continue
      addImage(await readImage(f), kind)
      added++
    }
    if (!added || !autoDetect || !mode) return
    if (kind === 'sketch') detect.sketches()
    else detect.photos()
  }

  return (
    <details open>
      <summary>Skizzen &amp; Fotos</summary>
      <label className="check">
        <input type="checkbox" checked={autoDetect} onChange={() => toggle('autoDetect')} /> Beim Hochladen automatisch von Claude erkennen lassen
      </label>
      {mode === null && (
        <div className="sub">
          <p className="hint">Für die Erkennung außerhalb von Claude wird ein Anthropic-API-Key gebraucht. Er bleibt nur in diesem Browser.</p>
          <input
            type="password"
            className="key"
            placeholder="sk-ant-…"
            value={key}
            onChange={(e) => {
              setKey(e.target.value)
              setApiKey(e.target.value.trim())
            }}
          />
        </div>
      )}

      <h4>1. Skizzen → Grundriss</h4>
      <DropZone kind="sketch" onFiles={onFiles}>
        Skizze oder Grundriss hierher ziehen
        <small>Raummaße, Türen und Fenster werden daraus erstellt. Maße einzeichnen!</small>
      </DropZone>
      <ImageList kind="sketch" />
      <Status st={ai.sketch} onStop={() => detect.stop('sketch')} onRun={detect.sketches} canRun={!!mode && nSketch > 0} runLabel="Grundriss aus Skizzen erstellen" />
      {underlay.imageId && (
        <div className="sub">
          <p className="hint">Unterlegte Skizze kalibrieren: reale Breite angeben und verschieben, bis die Wände übereinanderliegen.</p>
          <div className="grid3">
            <Num label="Breite real" value={underlay.widthCm} onChange={(v) => setUnderlay({ widthCm: Math.max(10, v) })} />
            <Num label="Versatz X" value={underlay.x} min={-1000} onChange={(v) => setUnderlay({ x: v })} />
            <Num label="Versatz Z" value={underlay.z} min={-1000} onChange={(v) => setUnderlay({ z: v })} />
          </div>
          <label className="field">
            <span>Deckkraft</span>
            <input type="range" min="0.1" max="1" step="0.05" value={underlay.opacity} onChange={(e) => setUnderlay({ opacity: Number(e.target.value) })} />
          </label>
          <button onClick={() => setUnderlay({ widthCm: room.width, x: 0, z: 0 })}>An Raumbreite anpassen</button>
        </div>
      )}

      <h4>2. Fotos → Einrichtung</h4>
      <DropZone kind="photo" onFiles={onFiles}>
        Fotos vom Bad hierher ziehen
        <small>WC, Dusche, Waschtisch usw. werden erkannt und im Grundriss platziert.</small>
      </DropZone>
      <ImageList kind="photo" />
      <Status st={ai.photo} onStop={() => detect.stop('photo')} onRun={detect.photos} canRun={!!mode && nPhoto > 0} runLabel="Objekte aus Fotos erkennen" />
      <p className="hint">Ergebnisse landen in der Variante „Aus Bildern“, deine anderen Varianten bleiben unverändert. Ändert sich der Grundriss, werden die Fotos automatisch neu ausgewertet.</p>
    </details>
  )
}

function useDetect() {
  const setAi = useStore((s) => s.setAi)
  const ctl = useRef({})
  const begin = (kind) => {
    ctl.current[kind]?.abort()
    const c = new AbortController()
    ctl.current[kind] = c
    return c
  }
  const fail = (kind, e) => {
    if (e?.code === 'cancelled' || e?.name === 'AbortError') return setAi(kind, { state: 'idle', text: '' })
    setAi(kind, { state: 'error', text: e?.message || String(e) })
  }
  const photos = async () => {
    const st = useStore.getState()
    const imgs = st.images.filter((i) => (i.kind ?? 'photo') === 'photo')
    if (!imgs.length) return
    const c = begin('photo')
    setAi('photo', { state: 'running', text: 'Claude sucht Objekte auf den Fotos… (bis zu einer Minute)' })
    try {
      const r = await analyzePhotos(imgs, st.room, st.detectedOpenings(), { signal: c.signal })
      if (c.signal.aborted) return
      useStore.getState().applyFixtures(r)
      const n = r.fixtures.length
      setAi('photo', {
        state: 'done',
        text: `${n} Objekt${n === 1 ? '' : 'e'} erkannt und platziert (Sicherheit: ${r.confidence || 'unbekannt'}).`,
        notes: r.notes,
      })
    } catch (e) {
      fail('photo', e)
    }
  }
  const sketches = async () => {
    const imgs = useStore.getState().images.filter((i) => i.kind === 'sketch')
    if (!imgs.length) return
    const c = begin('sketch')
    setAi('sketch', { state: 'running', text: 'Claude liest den Grundriss aus der Skizze… (bis zu einer Minute)' })
    try {
      const r = await analyzeSketches(imgs, { signal: c.signal })
      if (c.signal.aborted) return
      useStore.getState().applyRoom(r)
      const doors = r.openings.filter((o) => o.type === 'door').length
      const wins = r.openings.length - doors
      setAi('sketch', {
        state: 'done',
        text: `Raum ${r.room.width} × ${r.room.length} × ${r.room.height} cm, ${doors} Tür${doors === 1 ? '' : 'en'}, ${wins} Fenster (Sicherheit: ${r.confidence || 'unbekannt'}).`,
        notes: r.notes,
      })
      // Neuer Grundriss → Fotos neu einordnen
      const st = useStore.getState()
      if (st.autoDetect && st.images.some((i) => (i.kind ?? 'photo') === 'photo')) photos()
    } catch (e) {
      fail('sketch', e)
    }
  }
  const stop = (kind) => {
    ctl.current[kind]?.abort()
    setAi(kind, { state: 'idle', text: '' })
  }
  return { sketches, photos, stop }
}

function CatalogSection() {
  const addFixture = useStore((s) => s.addFixture)
  return (
    <details open>
      <summary>Objekte hinzufügen</summary>
      <div className="catalog">
        {CATALOG.map((c) => (
          <button key={c.type} onClick={() => addFixture(c.type)} title={`${c.w}×${c.d}×${c.h} cm`}>
            {c.name}
          </button>
        ))}
      </div>
      <p className="hint">Objekte im 3D-Raum mit der Maus ziehen. Sie rasten an Wänden ein. Tasten: R = drehen, Entf = löschen, Strg+D = duplizieren.</p>
    </details>
  )
}

function SelectedSection() {
  const selectedId = useStore((s) => s.selectedId)
  const variant = useActiveVariant()
  const f = variant.fixtures.find((x) => x.id === selectedId)
  const update = useStore((s) => s.updateFixture)
  const move = useStore((s) => s.moveFixture)
  const rotate = useStore((s) => s.rotateFixture)
  const dup = useStore((s) => s.duplicateFixture)
  const remove = useStore((s) => s.removeFixture)
  if (!f) return null
  const u = (patch) => {
    update(f.id, patch)
    move(f.id, patch.x ?? f.x, patch.z ?? f.z)
  }
  return (
    <details open className="selected">
      <summary>Ausgewählt: {f.name}</summary>
      <label className="field">
        <span>Bezeichnung</span>
        <input type="text" value={f.name} onChange={(e) => update(f.id, { name: e.target.value })} />
      </label>
      <div className="grid3">
        <Num label="Breite" value={f.w} onChange={(v) => u({ w: Math.max(1, v) })} />
        <Num label="Tiefe" value={f.d} onChange={(v) => u({ d: Math.max(1, v) })} />
        <Num label="Höhe" value={f.h} onChange={(v) => u({ h: Math.max(1, v) })} />
        <Num label="Pos. X" value={Math.round(f.x)} onChange={(v) => u({ x: v })} />
        <Num label="Pos. Z" value={Math.round(f.z)} onChange={(v) => u({ z: v })} />
        <Num label="Montagehöhe" value={f.elev} onChange={(v) => update(f.id, { elev: v })} />
      </div>
      <div className="grid3">
        <Color label="Farbe" value={f.color} onChange={(v) => update(f.id, { color: v })} />
        <Num label="Preis" value={f.price} unit="€" max={100000} onChange={(v) => update(f.id, { price: v })} />
      </div>
      {f.clearance && (
        <div className="grid3">
          <Num label="Bewegungsfl. B" value={f.clearance.w} onChange={(v) => update(f.id, { clearance: { ...f.clearance, w: v } })} />
          <Num label="Bewegungsfl. T" value={f.clearance.d} onChange={(v) => update(f.id, { clearance: { ...f.clearance, d: v } })} />
        </div>
      )}
      <div className="row">
        <button onClick={() => rotate(f.id)}>⟳ Drehen</button>
        <button onClick={() => dup(f.id)}>Duplizieren</button>
        <button className="danger" onClick={() => remove(f.id)}>Löschen</button>
      </div>
    </details>
  )
}

function MaterialSection() {
  const { materials } = useActiveVariant()
  const set = useStore((s) => s.setMaterials)
  return (
    <details>
      <summary>Fliesen &amp; Farben</summary>
      <h4>Boden</h4>
      <div className="grid3">
        <Color label="Fliese" value={materials.floor.color} onChange={(v) => set('floor', { color: v })} />
        <Color label="Fuge" value={materials.floor.grout} onChange={(v) => set('floor', { grout: v })} />
        <Num label="Format" value={materials.floor.size} min={5} onChange={(v) => set('floor', { size: Math.max(5, v) })} />
        <Num label="Preis/m²" value={materials.floor.price} unit="€" onChange={(v) => set('floor', { price: v })} />
      </div>
      <h4>Wand</h4>
      <div className="grid3">
        <Color label="Fliese" value={materials.wall.color} onChange={(v) => set('wall', { color: v })} />
        <Color label="Fuge" value={materials.wall.grout} onChange={(v) => set('wall', { grout: v })} />
        <Num label="Format" value={materials.wall.size} min={5} onChange={(v) => set('wall', { size: Math.max(5, v) })} />
        <Num label="Fliesenhöhe" value={materials.wall.height} onChange={(v) => set('wall', { height: Math.max(0, v) })} />
        <Num label="Preis/m²" value={materials.wall.price} unit="€" onChange={(v) => set('wall', { price: v })} />
        <Color label="Wandfarbe" value={materials.paint.color} onChange={(v) => set('paint', { color: v })} />
      </div>
      <p className="hint">Tipp: Fliesenhöhe = Raumhöhe für raumhoch gefliest, 0 für nur gestrichen.</p>
    </details>
  )
}

function CheckSection() {
  const variant = useActiveVariant()
  const room = useStore((s) => s.room)
  const showClearance = useStore((s) => s.showClearance)
  const toggle = useStore((s) => s.toggle)
  const select = useStore((s) => s.select)
  const issues = useMemo(() => checkPlan(variant.fixtures, room), [variant.fixtures, room])
  return (
    <details open>
      <summary>
        Prüfung {issues.length === 0 ? <b className="ok">✓</b> : <b className="bad">{issues.length}</b>}
      </summary>
      <label className="check">
        <input type="checkbox" checked={showClearance} onChange={() => toggle('showClearance')} /> Bewegungsflächen anzeigen
      </label>
      {issues.length === 0 ? (
        <p className="hint">Keine Kollisionen, alle Bewegungsflächen frei.</p>
      ) : (
        <ul className="issues">
          {issues.map((i, k) => (
            <li key={k} className={i.level} onClick={() => select(i.ids[0])}>
              {i.text}
            </li>
          ))}
        </ul>
      )}
      <p className="hint">Bewegungsflächen sind Richtwerte nach DIN 18011 (z. B. 75 cm Tiefe vor WC und Dusche). Für barrierefreie Bäder (DIN 18040-2) gelten 120×120 cm bzw. 150×150 cm.</p>
    </details>
  )
}

function CostSection() {
  const variant = useActiveVariant()
  const room = useStore((s) => s.room)
  const set = useStore((s) => s.setMaterials)
  const m = variant.materials
  const floorArea = (room.width * room.length) / 10000
  const tileH = Math.min(m.wall.height, room.height)
  const openings = variant.fixtures
    .filter((f) => f.type === 'door' || f.type === 'window')
    .reduce((a, f) => a + (f.w * Math.max(0, Math.min(f.elev + f.h, tileH) - f.elev)) / 10000, 0)
  const wallArea = Math.max(0, (2 * (room.width + room.length) * tileH) / 10000 - openings)
  const rows = [
    ...variant.fixtures.filter((f) => f.price > 0).map((f) => [f.name, f.price]),
    [`Bodenfliesen ${floorArea.toFixed(1)} m² (+10 % Verschnitt)`, floorArea * 1.1 * m.floor.price],
    [`Wandfliesen ${wallArea.toFixed(1)} m² (+10 % Verschnitt)`, wallArea * 1.1 * m.wall.price],
  ]
  const sum = rows.reduce((a, [, p]) => a + p, 0) + (m.labor || 0)
  return (
    <details>
      <summary>Kosten (Schätzung) <b>{eur(sum)}</b></summary>
      <table className="costs">
        <tbody>
          {rows.map(([n, p], i) => (
            <tr key={i}>
              <td>{n}</td>
              <td>{eur(p)}</td>
            </tr>
          ))}
          <tr>
            <td>Handwerker / Montage</td>
            <td>
              <input type="number" value={m.labor || 0} min={0} step={100} onChange={(e) => set('labor', Number(e.target.value))} />
            </td>
          </tr>
          <tr className="total">
            <td>Summe</td>
            <td>{eur(sum)}</td>
          </tr>
        </tbody>
      </table>
      <p className="hint">Preise sind Platzhalter. Beim ausgewählten Objekt anpassen.</p>
    </details>
  )
}

export default function Sidebar() {
  return (
    <aside className="sidebar">
      <RoomSection />
      <UploadSection />
      <CatalogSection />
      <SelectedSection />
      <CheckSection />
      <MaterialSection />
      <CostSection />
    </aside>
  )
}
