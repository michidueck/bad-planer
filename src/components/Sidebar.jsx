import { useEffect, useMemo, useState } from 'react'
import { useStore, useActivePlan } from '../store'
import { confirmAsk } from './Dialog'
import { CATEGORIES, CONNECTIONS, connByType } from '../catalog'
import { checkPlan, polyArea, perimeter, wallInfo, wallName, locateOnWall, rectPoints, round1, bounds, offsetPolygon } from '../geometry'
import { tileSummary, screedSummary, wallTileGeometry, tileAreaCm2, adhesiveKgPerM2, groutKgPerM2, SCREED_BAG } from '../calc'

const eur = (n) => n.toLocaleString('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 })
const de = (n, d = 2) => n.toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d })
const st = () => useStore.getState()

// Zahlenfeld: übernimmt gültige Werte sofort (live) oder erst bei Enter/Verlassen (commitOnBlur).
function Num({ label, value, onChange, min = -100000, max = 100000, step = 1, unit = 'cm', disabled, commitOnBlur, title }) {
  const [text, setText] = useState(String(value ?? '').replace('.', ','))
  const [focus, setFocus] = useState(false)
  useEffect(() => {
    if (!focus) setText(String(value ?? '').replace('.', ','))
  }, [value, focus])
  const parse = (t) => {
    const v = parseFloat(String(t).replace(',', '.'))
    return Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : null
  }
  const commit = (t) => {
    const v = parse(t)
    if (v !== null && v !== value) onChange(v)
  }
  return (
    <label className="field" title={title}>
      <span>{label}</span>
      <div className={'inp' + (disabled ? ' disabled' : '')}>
        <input
          type="text"
          inputMode="decimal"
          value={text}
          disabled={disabled}
          step={step}
          onFocus={() => setFocus(true)}
          onBlur={(e) => {
            setFocus(false)
            commit(e.target.value)
          }}
          onChange={(e) => {
            setText(e.target.value)
            if (!commitOnBlur) commit(e.target.value)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              commit(e.target.value)
              e.target.blur()
            }
          }}
        />
        {unit && <em>{unit}</em>}
      </div>
    </label>
  )
}

function Text({ label, value, onChange }) {
  return (
    <label className="field">
      <span>{label}</span>
      <input type="text" value={value} onChange={(e) => onChange(e.target.value)} />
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

function Select({ label, value, onChange, options, disabled }) {
  return (
    <label className="field">
      <span>{label}</span>
      <select value={value ?? ''} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
        {options.map(([v, n]) => (
          <option key={v} value={v}>
            {n}
          </option>
        ))}
      </select>
    </label>
  )
}

function LockButton({ kind, item }) {
  return (
    <button className={item.locked ? 'on lock' : 'lock'} onClick={() => st().updateItem(kind, item.id, { locked: !item.locked })} title={item.locked ? 'Fixiert: kann nicht verschoben, gedreht oder gelöscht werden' : 'Fixieren, damit es beim Anklicken nicht mehr verrutscht'}>
      {item.locked ? '🔒 Fixiert' : '🔓 Fixieren'}
    </button>
  )
}

// ---------------- Räume ----------------

function RoomsSection() {
  const plan = useActivePlan()
  const selected = useStore((s) => s.selected)
  const [w, setW] = useState(300)
  const [l, setL] = useState(400)
  const addRect = () => {
    const polys = plan.rooms.map((r) => offsetPolygon(r.points, r.wallThickness ?? 12))
    const x0 = polys.length ? bounds(polys).x1 + 12 : 0
    st().addRoom(rectPoints(x0, 0, x0 + w, l))
    window.dispatchEvent(new Event('plan:fit'))
  }
  return (
    <details open>
      <summary>Räume {plan.rooms.length > 0 && <b>{de(plan.rooms.reduce((s, r) => s + polyArea(r.points), 0) / 10000)} m²</b>}</summary>
      {plan.rooms.length > 0 && (
        <ul className="list">
          {plan.rooms.map((r) => (
            <li key={r.id} className={selected?.kind === 'room' && selected.id === r.id ? 'on' : ''} onClick={() => st().select({ kind: 'room', id: r.id })}>
              <span>
                {r.locked ? '🔒 ' : ''}
                {r.name}
              </span>
              <em>{de(polyArea(r.points) / 10000)} m²</em>
            </li>
          ))}
        </ul>
      )}
      <div className="row">
        <button className="primary" onClick={() => st().setTool('room')}>
          ▭ Raum zeichnen
        </button>
      </div>
      <div className="grid3 tight">
        <Num label="Breite" value={w} min={20} onChange={setW} />
        <Num label="Länge" value={l} min={20} onChange={setL} />
        <label className="field">
          <span>&nbsp;</span>
          <button onClick={addRect}>+ Rechteckraum</button>
        </label>
      </div>
      <p className="hint">Im Grundriss zeichnen: Rechteck aufziehen oder als Polygon Ecke für Ecke klicken (Längen lassen sich eintippen). Wandmaße eines ausgewählten Raums kannst du direkt im Plan anklicken und ändern.</p>
    </details>
  )
}

function RoomPanel({ room }) {
  const plan = useActivePlan()
  const [tileTop, setTileTop] = useState(120)
  const u = (patch) => st().updateItem('room', room.id, patch)
  const sc = screedSummary(plan).find((x) => x.room.id === room.id)
  const L = room.locked
  return (
    <>
      <Text label="Name" value={room.name} onChange={(v) => u({ name: v })} />
      <div className="grid3">
        <Num label="Raumhöhe (roh)" value={room.height} min={100} onChange={(v) => u({ height: v })} title="Rohfußboden bis Rohdecke" />
        <Num label="Wanddicke" value={room.wallThickness} min={0} max={100} onChange={(v) => u({ wallThickness: v })} disabled={L} />
        <Num label="Estrich" value={room.screed} min={0} max={50} step={0.5} onChange={(v) => u({ screed: v })} title="Estrichstärke für den ganzen Raum. Abweichende Bereiche als Estrichzone zeichnen." />
        <Num label="Belag inkl. Kleber" value={room.covering} min={0} max={10} step={0.1} onChange={(v) => u({ covering: v })} />
        <Color label="Wandfarbe" value={room.wallColor} onChange={(v) => u({ wallColor: v })} />
        <Color label="Bodenfarbe" value={room.floorColor} onChange={(v) => u({ floorColor: v })} />
      </div>
      <p className="hint">
        Fläche {de(polyArea(room.points) / 10000)} m² · Umfang {de(perimeter(room.points) / 100)} m · lichte Höhe {de(sc.clearHeight, 1)} cm · Estrich ca. {de(sc.m3, 3)} m³
      </p>
      <h4>Wände (lichte Länge)</h4>
      <div className="walls">
        {room.points.map((_, i) => (
          <Num key={i + '-' + room.points.length} label={`Wand ${wallName(room.points, i)}`} value={round1(wallInfo(room.points, i).L)} min={1} commitOnBlur disabled={L} onChange={(v) => st().setWallLength(room.id, i, v)} title="Neue Länge eingeben: die Wand wird gestreckt, die gegenüberliegende Seite wandert mit." />
        ))}
      </div>
      <h4>Fliesen in diesem Raum</h4>
      <div className="row">
        <button onClick={() => st().tileRoomFloor(room.id)}>▦ Boden komplett fliesen</button>
      </div>
      <div className="row center">
        <button onClick={() => st().tileRoomWalls(room.id, tileTop)}>▦ Alle Wände fliesen bis</button>
        <div className="inp small">
          <input type="number" value={tileTop} min={0} onChange={(e) => setTileTop(Number(e.target.value))} />
          <em>cm</em>
        </div>
      </div>
      <div className="row">
        <button onClick={() => st().setTool('tile')}>Fliesenfläche zeichnen</button>
        <button onClick={() => st().setTool('screed')}>Estrichzone zeichnen</button>
      </div>
      <div className="row">
        <LockButton kind="room" item={room} />
        <button onClick={() => st().duplicateItem('room', room.id)}>Duplizieren</button>
        <button className="danger" disabled={L} onClick={async () => (await confirmAsk(`Raum „${room.name}“ mit seinen Fliesenflächen und Estrichzonen löschen?`, 'Löschen', true)) && st().removeItem('room', room.id)}>
          Löschen
        </button>
      </div>
    </>
  )
}

// ---------------- Objekte ----------------

function FixturePanel({ f }) {
  const u = (patch) => st().updateFixture(f.id, patch)
  const L = f.locked
  return (
    <>
      <Text label="Bezeichnung" value={f.name} onChange={(v) => u({ name: v })} />
      <div className="grid3">
        <Num label="Breite" value={f.w} min={1} disabled={L} onChange={(v) => u({ w: v })} />
        <Num label="Tiefe" value={f.d} min={1} disabled={L} onChange={(v) => u({ d: v })} />
        <Num label="Höhe" value={f.h} min={1} onChange={(v) => u({ h: v })} />
        <Num label="Pos. X" value={round1(f.x)} disabled={L} commitOnBlur onChange={(v) => u({ x: v })} />
        <Num label="Pos. Z" value={round1(f.z)} disabled={L} commitOnBlur onChange={(v) => u({ z: v })} />
        <Num label="Drehung" value={round1(f.rot)} unit="°" min={-360} max={360} disabled={L} commitOnBlur onChange={(v) => u({ rot: ((v % 360) + 360) % 360 })} />
        <Num label={f.mount === 'opening' ? 'Brüstung/Unterk.' : 'Montagehöhe'} value={f.elev} min={0} onChange={(v) => u({ elev: v })} />
        <Color label="Farbe" value={f.color} onChange={(v) => u({ color: v })} />
        <Num label="Preis" value={f.price} unit="€" min={0} onChange={(v) => u({ price: v })} />
      </div>
      {f.type === 'door' && (
        <div className="grid3">
          <Select label="Anschlag" value={f.hinge ?? 'left'} options={[['left', 'links'], ['right', 'rechts']]} onChange={(v) => u({ hinge: v })} />
          <Select label="Öffnet" value={f.swing ?? 'in'} options={[['in', 'nach innen'], ['out', 'nach außen']]} onChange={(v) => u({ swing: v })} />
        </div>
      )}
      {f.clearance && (
        <div className="grid3">
          <Num label="Bewegungsfl. B" value={f.clearance.w} min={0} onChange={(v) => u({ clearance: { ...f.clearance, w: v } })} />
          <Num label="Bewegungsfl. T" value={f.clearance.d} min={0} onChange={(v) => u({ clearance: { ...f.clearance, d: v } })} />
        </div>
      )}
      <div className="row">
        <LockButton kind="fixture" item={f} />
        <button disabled={L} onClick={() => st().rotateFixture(f.id, 90)}>
          ⟳ 90°
        </button>
        <button disabled={L} onClick={() => st().rotateFixture(f.id, 15)}>
          ⟳ 15°
        </button>
        <button onClick={() => st().duplicateItem('fixture', f.id)}>Duplizieren</button>
        <button className="danger" disabled={L} onClick={() => st().removeItem('fixture', f.id)}>
          Löschen
        </button>
      </div>
    </>
  )
}

function CatalogSection() {
  const [open, setOpen] = useState('Bad')
  return (
    <details open>
      <summary>Möbel &amp; Objekte</summary>
      <div className="cats">
        {CATEGORIES.map((c) => (
          <button key={c.name} className={open === c.name ? 'on' : ''} onClick={() => setOpen(c.name)}>
            {c.name}
          </button>
        ))}
      </div>
      <div className="catalog">
        {CATEGORIES.find((c) => c.name === open).items.map((c) => (
          <button key={c.name} onClick={() => st().addFixture(open + ':' + c.name)} title={`${c.w}×${c.d}×${c.h} cm`}>
            {c.name}
          </button>
        ))}
      </div>
      <p className="hint">Neue Objekte landen an einer freien Wand des ausgewählten Raums. Ziehen mit der Maus (rastet an Wänden ein). Tasten: R = drehen, Entf = löschen, Strg+D = duplizieren, L = fixieren.</p>
    </details>
  )
}

// ---------------- Anschlüsse ----------------

function connPlace(c, rooms) {
  const def = connByType[c.type]
  if (def.mount !== 'wall') return def.mount === 'ceiling' ? 'Decke' : 'Boden'
  const loc = locateOnWall(c, rooms)
  if (!loc) return 'frei'
  return `${loc.room.name}, Wand ${wallName(loc.room.points, loc.i)}`
}

function ConnPanel({ c }) {
  const plan = useActivePlan()
  const def = connByType[c.type]
  const u = (patch) => st().updateItem('conn', c.id, patch)
  const loc = def.mount === 'wall' ? locateOnWall(c, plan.rooms) : null
  const L = c.locked
  const setAlong = (t) => {
    const w = wallInfo(loc.room.points, loc.i)
    const tt = Math.max(0, Math.min(w.L, t))
    u({ x: round1(w.p.x + w.u.x * tt + w.n.x * 0.5), z: round1(w.p.z + w.u.z * tt + w.n.z * 0.5) })
  }
  return (
    <>
      <div className="grid2">
        <Select label="Art" value={c.type} disabled={L} options={CONNECTIONS.map((k) => [k.type, k.name])} onChange={(v) => u({ type: v, name: connByType[v].name })} />
        <Text label="Bezeichnung" value={c.name} onChange={(v) => u({ name: v })} />
      </div>
      <div className="grid3">
        {def.mount === 'wall' && <Num label="Höhe über OKFF" value={c.y} min={0} disabled={L} onChange={(v) => u({ y: v })} />}
        {loc && <Num label={`Abstand ab Ecke ${wallName(loc.room.points, loc.i).split('–')[0]}`} value={round1(loc.t)} min={0} disabled={L} commitOnBlur onChange={setAlong} />}
        {!loc && <Num label="Pos. X" value={round1(c.x)} disabled={L} commitOnBlur onChange={(v) => u({ x: v })} />}
        {!loc && <Num label="Pos. Z" value={round1(c.z)} disabled={L} commitOnBlur onChange={(v) => u({ z: v })} />}
      </div>
      <Text label="Notiz (z. B. DN, Absicherung)" value={c.note} onChange={(v) => u({ note: v })} />
      <p className="hint">
        Lage: {connPlace(c, plan.rooms)}
        {loc ? `, ${de(loc.t, 0)} cm ab ${wallName(loc.room.points, loc.i).split('–')[0]}, ${de(loc.L - loc.t, 0)} cm ab ${wallName(loc.room.points, loc.i).split('–')[1]}` : ''}
      </p>
      <div className="row">
        <LockButton kind="conn" item={c} />
        <button onClick={() => st().duplicateItem('conn', c.id)}>Duplizieren</button>
        <button className="danger" disabled={L} onClick={() => st().removeItem('conn', c.id)}>
          Löschen
        </button>
      </div>
    </>
  )
}

function ConnectionsSection() {
  const plan = useActivePlan()
  const selected = useStore((s) => s.selected)
  const [type, setType] = useState('kw')
  return (
    <details open>
      <summary>Anschlüsse {plan.connections.length > 0 && <b>{plan.connections.length}</b>}</summary>
      <div className="row center">
        <select value={type} onChange={(e) => setType(e.target.value)} className="grow">
          {CONNECTIONS.map((c) => (
            <option key={c.type} value={c.type}>
              {c.code} – {c.name}
            </option>
          ))}
        </select>
        <button onClick={() => st().addConnection(type)}>+ Setzen</button>
      </div>
      {plan.connections.length > 0 && (
        <table className="tbl conns">
          <thead>
            <tr>
              <th></th>
              <th>Anschluss</th>
              <th>Lage</th>
              <th>Höhe</th>
            </tr>
          </thead>
          <tbody>
            {plan.connections.map((c) => {
              const def = connByType[c.type]
              const loc = def.mount === 'wall' ? locateOnWall(c, plan.rooms) : null
              return (
                <tr key={c.id} className={selected?.kind === 'conn' && selected.id === c.id ? 'on' : ''} onClick={() => st().select({ kind: 'conn', id: c.id })}>
                  <td>
                    <i className="dot" style={{ background: def.color }} />
                  </td>
                  <td>
                    {c.locked ? '🔒 ' : ''}
                    {c.name}
                  </td>
                  <td>{loc ? `${wallName(loc.room.points, loc.i)} · ${de(loc.t, 0)} cm` : connPlace(c, plan.rooms)}</td>
                  <td>{def.mount === 'wall' ? `${de(c.y, 0)} cm` : '–'}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
      <p className="hint">Wandanschlüsse rasten auf der nächsten Wand ein. „Lage“ = Abstand ab der ersten Ecke der Wand, Höhe über fertigem Fußboden (OKFF).</p>
    </details>
  )
}

// ---------------- Fliesen ----------------

function TilePanel({ a }) {
  const plan = useActivePlan()
  const u = (patch) => st().updateItem('tile', a.id, patch)
  const L = a.locked
  const area = tileAreaCm2(a, plan.rooms, plan.fixtures)
  const g = a.kind === 'wall' ? wallTileGeometry(a, plan.rooms, plan.fixtures) : null
  const room = plan.rooms.find((r) => r.id === a.roomId)
  return (
    <>
      <div className="grid2">
        <Text label="Name" value={a.name} onChange={(v) => u({ name: v })} />
        <Select label="Fliese" value={a.tileTypeId} options={plan.tileTypes.map((t) => [t.id, t.name])} onChange={(v) => u({ tileTypeId: v })} />
      </div>
      {a.kind === 'wall' && (
        <>
          <div className="grid2">
            <Select label="Raum" value={a.roomId} disabled={L} options={plan.rooms.map((r) => [r.id, r.name])} onChange={(v) => u({ roomId: v, edge: 0 })} />
            {room && <Select label="Wand" value={a.edge} disabled={L} options={room.points.map((_, i) => [i, `${wallName(room.points, i)} (${de(wallInfo(room.points, i).L, 0)} cm)`])} onChange={(v) => u({ edge: Number(v) })} />}
          </div>
          {g && (
            <div className="grid2">
              <Num label="Von (ab Ecke)" value={round1(g.from)} min={0} disabled={L} onChange={(v) => u({ from: v })} />
              <Num label="Bis" value={round1(g.to)} min={0} disabled={L} onChange={(v) => u({ to: v })} />
              <Num label="Höhe von (OKFF)" value={g.bottom} min={0} disabled={L} onChange={(v) => u({ bottom: v })} />
              <Num label="Höhe bis" value={g.top} min={0} disabled={L} onChange={(v) => u({ top: v })} />
            </div>
          )}
          {g && (
            <p className="hint">
              {de(g.gross / 10000)} m² brutto{g.openings > 0 ? ` − ${de(g.openings / 10000)} m² Öffnungen (${g.cut.join(', ')})` : ''} = <b>{de(g.net / 10000)} m²</b>
            </p>
          )}
        </>
      )}
      {a.kind === 'floor' && (
        <p className="hint">
          Fläche <b>{de(area / 10000)} m²</b>
          {room ? ` in ${room.name}` : ''}. Ecken im Plan ziehen, Doppelklick auf eine Ecke löscht sie.
        </p>
      )}
      <div className="row">
        <LockButton kind="tile" item={a} />
        <button className="danger" disabled={L} onClick={() => st().removeItem('tile', a.id)}>
          Löschen
        </button>
      </div>
    </>
  )
}

function TileTypeEditor({ t }) {
  const u = (patch) => st().updateTileType(t.id, patch)
  return (
    <div className="sub">
      <div className="grid2">
        <Text label="Name" value={t.name} onChange={(v) => u({ name: v })} />
        <div className="grid2 inner">
          <Color label="Fliese" value={t.color} onChange={(v) => u({ color: v })} />
          <Color label="Fuge" value={t.grout} onChange={(v) => u({ grout: v })} />
        </div>
      </div>
      <div className="grid3">
        <Num label="Fliese Breite" value={t.w} min={1} onChange={(v) => u({ w: v })} />
        <Num label="Fliese Höhe" value={t.h} min={1} onChange={(v) => u({ h: v })} />
        <Num label="Fugenbreite" value={t.joint} min={0} max={30} step={0.5} unit="mm" onChange={(v) => u({ joint: v })} />
        <Num label="Fliesenstärke" value={t.thick} min={1} max={40} unit="mm" onChange={(v) => u({ thick: v })} />
        <Num label="Verschnitt" value={t.waste} min={0} max={100} unit="%" onChange={(v) => u({ waste: v })} title="Üblich: 10 % (gerade), 15 % (diagonal/Fischgrät), mehr bei vielen Ecken" />
        <Num label="Paket" value={t.pack} min={0} step={0.01} unit="m²" onChange={(v) => u({ pack: v })} title="m² pro Paket (0 = einzeln)" />
        <Num label="Preis" value={t.price} min={0} unit="€/m²" onChange={(v) => u({ price: v })} />
      </div>
    </div>
  )
}

function TilesSection() {
  const plan = useActivePlan()
  const selected = useStore((s) => s.selected)
  const current = useStore((s) => s.currentTileType)
  const summary = useMemo(() => tileSummary(plan), [plan])
  const [edit, setEdit] = useState(null)
  const total = summary.reduce((s, x) => s + x.net, 0)
  return (
    <details open>
      <summary>Fliesen {total > 0 && <b>{de(total)} m²</b>}</summary>
      <table className="tbl tiles">
        <thead>
          <tr>
            <th>Fliese</th>
            <th>Fläche</th>
            <th>+Verschn.</th>
            <th>Stück</th>
            <th>Pakete</th>
          </tr>
        </thead>
        <tbody>
          {summary.map((x) => (
            <tr key={x.tile.id} className={current === x.tile.id ? 'on' : ''} onClick={() => st().setCurrentTileType(x.tile.id)} title="Klicken: für neue Flächen verwenden">
              <td>
                <i className="dot sq" style={{ background: x.tile.color, borderColor: x.tile.grout }} />
                {x.tile.name}
              </td>
              <td>{de(x.net)} m²</td>
              <td>{de(x.withWaste)} m²</td>
              <td>
                <b>{x.pieces}</b>
              </td>
              <td>{x.packs ?? '–'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {summary.some((x) => x.net > 0) && (
        <p className="hint">
          Zubehör ca.:{' '}
          {summary
            .filter((x) => x.net > 0)
            .map((x) => `${x.tile.name}: ${x.adhesive} kg Fliesenkleber (${de(adhesiveKgPerM2(x.tile), 1)} kg/m²), ${de(x.grout, 1)} kg Fugenmörtel (${de(groutKgPerM2(x.tile), 2)} kg/m²)`)
            .join(' · ')}
        </p>
      )}
      <div className="row">
        {plan.tileTypes.map((t) => (
          <button key={t.id} className={edit === t.id ? 'on' : ''} onClick={() => setEdit(edit === t.id ? null : t.id)}>
            ✎ {t.name}
          </button>
        ))}
        <button onClick={() => setEdit(st().addTileType())}>+ Fliese</button>
      </div>
      {edit && plan.tileTypes.find((t) => t.id === edit) && (
        <>
          <TileTypeEditor t={plan.tileTypes.find((t) => t.id === edit)} />
          {plan.tileTypes.length > 1 && (
            <button className="danger" onClick={async () => { if (await confirmAsk('Fliesensorte löschen? Flächen bekommen die erste Sorte.', 'Löschen', true)) { st().removeTileType(edit); setEdit(null) } }}>
              Fliesensorte löschen
            </button>
          )}
        </>
      )}
      <h4>Flächen</h4>
      {plan.tileAreas.length === 0 ? (
        <p className="hint">Noch keine Fliesenflächen. Im Plan „▦ Fliesenfläche“ wählen und aufziehen, oder beim Raum „Boden komplett fliesen“ / „Alle Wände fliesen“.</p>
      ) : (
        <ul className="list">
          {plan.tileAreas.map((a) => (
            <li key={a.id} className={selected?.kind === 'tile' && selected.id === a.id ? 'on' : ''} onClick={() => st().select({ kind: 'tile', id: a.id })}>
              <span>
                {a.locked ? '🔒 ' : ''}
                {a.kind === 'floor' ? '⬚ ' : '▯ '}
                {a.name}
              </span>
              <em>{de(tileAreaCm2(a, plan.rooms, plan.fixtures) / 10000)} m²</em>
            </li>
          ))}
        </ul>
      )}
      <p className="hint">Stückzahl = Fläche + Verschnitt ÷ Fliesenformat, aufgerundet. Türen und Fenster werden bei Wandflächen automatisch abgezogen. Kleber/Fuge sind Richtwerte, bitte Herstellerangaben prüfen.</p>
    </details>
  )
}

// ---------------- Estrich ----------------

function ScreedPanel({ z }) {
  const plan = useActivePlan()
  const u = (patch) => st().updateItem('screed', z.id, patch)
  const room = plan.rooms.find((r) => r.id === z.roomId)
  const a = polyArea(z.points)
  return (
    <>
      <div className="grid2">
        <Text label="Name" value={z.name} onChange={(v) => u({ name: v })} />
        <Num label="Estrichstärke" value={z.thickness} min={0} max={50} step={0.5} disabled={z.locked} onChange={(v) => u({ thickness: v })} />
      </div>
      <p className="hint">
        Fläche {de(a / 10000)} m² · Volumen {de((a * z.thickness) / 1e6, 3)} m³{room ? ` · Raum „${room.name}“ hat ${de(room.screed, 1)} cm` : ' · liegt in keinem Raum'}
      </p>
      <div className="row">
        <LockButton kind="screed" item={z} />
        <button className="danger" disabled={z.locked} onClick={() => st().removeItem('screed', z.id)}>
          Löschen
        </button>
      </div>
    </>
  )
}

function ScreedSection() {
  const plan = useActivePlan()
  const rows = useMemo(() => screedSummary(plan), [plan])
  if (!plan.rooms.length) return null
  const m3 = rows.reduce((s, r) => s + r.m3, 0)
  return (
    <details>
      <summary>Estrich {m3 > 0 && <b>{de(m3, 2)} m³</b>}</summary>
      <table className="tbl">
        <thead>
          <tr>
            <th>Raum</th>
            <th>Stärke</th>
            <th>Fläche</th>
            <th>Volumen</th>
            <th>Säcke</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.room.id} onClick={() => st().select({ kind: 'room', id: r.room.id })}>
              <td>{r.room.name}</td>
              <td>
                {de(r.room.screed, 1)} cm{r.zones.length ? ` +${r.zones.length} Zone${r.zones.length > 1 ? 'n' : ''}` : ''}
              </td>
              <td>{de(r.areaM2)} m²</td>
              <td>{de(r.m3, 3)} m³</td>
              <td>{r.bags}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="hint">Säcke à {SCREED_BAG} kg Fertigestrich bei ca. 2 t/m³ (Zementestrich). Stärke je Raum beim Raum einstellen; abweichende Bereiche (z. B. Gefälle, Dusche) als „▤ Estrichzone“ zeichnen.</p>
    </details>
  )
}

// ---------------- Prüfung + Kosten ----------------

function CheckSection() {
  const plan = useActivePlan()
  const showClearance = useStore((s) => s.showClearance)
  const issues = useMemo(() => checkPlan(plan.fixtures, plan.rooms), [plan.fixtures, plan.rooms])
  return (
    <details>
      <summary>Prüfung {issues.length === 0 ? <b className="ok">✓</b> : <b className="bad">{issues.length}</b>}</summary>
      <label className="check">
        <input type="checkbox" checked={showClearance} onChange={() => st().toggle('showClearance')} /> Bewegungsflächen anzeigen
      </label>
      {issues.length === 0 ? (
        <p className="hint">Keine Kollisionen, alle Bewegungsflächen frei.</p>
      ) : (
        <ul className="issues">
          {issues.map((i, k) => (
            <li key={k} className={i.level} onClick={() => st().select({ kind: 'fixture', id: i.ids[0] })}>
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
  const plan = useActivePlan()
  const tiles = useMemo(() => tileSummary(plan), [plan])
  const screedArea = plan.rooms.reduce((s, r) => s + polyArea(r.points), 0) / 10000
  const rows = [
    ...plan.fixtures.filter((f) => f.price > 0).map((f) => [f.name, f.price]),
    ...tiles.filter((t) => t.net > 0).map((t) => [`${t.tile.name}: ${de(t.buyM2)} m²${t.packs ? ` (${t.packs} Pakete)` : ''}`, t.cost]),
    ...(plan.screedPrice > 0 && screedArea > 0 ? [[`Estrich ${de(screedArea)} m² à ${eur(plan.screedPrice)}`, screedArea * plan.screedPrice]] : []),
  ]
  const sum = rows.reduce((a, [, p]) => a + p, 0) + (plan.labor || 0)
  return (
    <details>
      <summary>
        Kosten (Schätzung) <b>{eur(sum)}</b>
      </summary>
      <table className="costs">
        <tbody>
          {rows.map(([n, p], i) => (
            <tr key={i}>
              <td>{n}</td>
              <td>{eur(p)}</td>
            </tr>
          ))}
          <tr>
            <td>Estrich €/m²</td>
            <td>
              <input type="number" value={plan.screedPrice || 0} min={0} onChange={(e) => st().setPlanValue('screedPrice', Number(e.target.value))} />
            </td>
          </tr>
          <tr>
            <td>Handwerker / Montage</td>
            <td>
              <input type="number" value={plan.labor || 0} min={0} step={100} onChange={(e) => st().setPlanValue('labor', Number(e.target.value))} />
            </td>
          </tr>
          <tr className="total">
            <td>Summe</td>
            <td>{eur(sum)}</td>
          </tr>
        </tbody>
      </table>
      <p className="hint">Preise sind Platzhalter: beim Objekt bzw. bei der Fliesensorte anpassen.</p>
    </details>
  )
}

// ---------------- Auswahl ----------------

const KIND_TITLE = { room: 'Raum', fixture: 'Objekt', conn: 'Anschluss', tile: 'Fliesenfläche', screed: 'Estrichzone' }

function SelectedSection() {
  const plan = useActivePlan()
  const selected = useStore((s) => s.selected)
  if (!selected) return null
  const coll = { room: plan.rooms, fixture: plan.fixtures, conn: plan.connections, tile: plan.tileAreas, screed: plan.screedZones }[selected.kind]
  const item = coll?.find((i) => i.id === selected.id)
  if (!item) return null
  return (
    <details open className="selected" key={item.id}>
      <summary>
        {KIND_TITLE[selected.kind]}: {item.name}
        {item.locked && <b title="fixiert">🔒</b>}
      </summary>
      {selected.kind === 'room' && <RoomPanel room={item} />}
      {selected.kind === 'fixture' && <FixturePanel f={item} />}
      {selected.kind === 'conn' && <ConnPanel c={item} />}
      {selected.kind === 'tile' && <TilePanel a={item} />}
      {selected.kind === 'screed' && <ScreedPanel z={item} />}
    </details>
  )
}

export default function Sidebar() {
  return (
    <aside className="sidebar">
      <SelectedSection />
      <RoomsSection />
      <CatalogSection />
      <ConnectionsSection />
      <TilesSection />
      <ScreedSection />
      <CheckSection />
      <CostSection />
    </aside>
  )
}
