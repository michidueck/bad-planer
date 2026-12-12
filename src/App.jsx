import { useEffect, useRef } from 'react'
import Scene from './components/Scene'
import Plan2D from './components/Plan2D'
import Sidebar from './components/Sidebar'
import DialogHost, { ask, confirmAsk, promptAsk, notify } from './components/Dialog'
import { useStore } from './store'
import { connByType } from './catalog'
import { tileSummary, screedSummary } from './calc'
import { locateOnWall, wallName, polyArea } from './geometry'

function download(name, href) {
  const a = document.createElement('a')
  a.href = href
  a.download = name
  a.click()
}
function downloadText(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  download(name, url)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const n2 = (v, d = 2) => v.toFixed(d).replace('.', ',')

// Material- und Anschlussliste als CSV (Semikolon, für Excel/Numbers auf Deutsch).
function materialCsv(plan) {
  const rows = [['Bereich', 'Position', 'Menge', 'Einheit', 'Details']]
  for (const r of plan.rooms) rows.push(['Raum', r.name, n2(polyArea(r.points) / 10000), 'm²', `Höhe ${r.height} cm, Estrich ${r.screed} cm, Belag ${r.covering} cm`])
  for (const t of tileSummary(plan).filter((x) => x.net > 0)) {
    rows.push(['Fliesen', t.tile.name, n2(t.net), 'm² netto', `${t.tile.w}×${t.tile.h} cm, Fuge ${t.tile.joint} mm`])
    rows.push(['Fliesen', t.tile.name + ' inkl. Verschnitt', n2(t.withWaste), 'm²', `${t.tile.waste} % Verschnitt`])
    rows.push(['Fliesen', t.tile.name, String(t.pieces), 'Stück', t.packs ? `${t.packs} Pakete à ${t.tile.pack} m²` : ''])
    rows.push(['Fliesen', 'Fliesenkleber für ' + t.tile.name, String(t.adhesive), 'kg', 'Richtwert'])
    rows.push(['Fliesen', 'Fugenmörtel für ' + t.tile.name, n2(t.grout, 1), 'kg', 'Richtwert'])
  }
  for (const s of screedSummary(plan)) rows.push(['Estrich', s.room.name, n2(s.m3, 3), 'm³', `ca. ${s.bags} Säcke à 40 kg`])
  for (const c of plan.connections) {
    const def = connByType[c.type]
    const loc = def.mount === 'wall' ? locateOnWall(c, plan.rooms) : null
    rows.push(['Anschluss', c.name, '1', 'Stk', loc ? `${loc.room.name}, Wand ${wallName(loc.room.points, loc.i)}, ${Math.round(loc.t)} cm ab Ecke, ${c.y} cm über OKFF${c.note ? ', ' + c.note : ''}` : `${def.mount}, X ${Math.round(c.x)} / Z ${Math.round(c.z)}${c.note ? ', ' + c.note : ''}`])
  }
  for (const f of plan.fixtures) rows.push(['Objekt', f.name, '1', 'Stk', `${f.w}×${f.d}×${f.h} cm${f.price ? `, ${f.price} €` : ''}`])
  return '﻿' + rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(';')).join('\r\n')
}

function Toolbar() {
  const s = useStore()
  const fileInput = useRef()
  const plan = s.plan()

  const saveJson = () => downloadText('raumplanung.json', JSON.stringify(s.exportProject()), 'application/json')
  const loadJson = async (file) => {
    try {
      s.importProject(JSON.parse(await file.text()))
      setTimeout(() => {
        window.dispatchEvent(new Event('plan:fit'))
        window.dispatchEvent(new Event('plan:fit3d'))
      }, 50)
    } catch (e) {
      notify('Datei konnte nicht geladen werden: ' + e.message)
    }
  }
  const screenshot = () => {
    if (s.view === '2d') {
      const svg = document.querySelector('.plan2d svg')
      if (!svg) return
      const clone = svg.cloneNode(true)
      clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
      clone.setAttribute('width', svg.clientWidth)
      clone.setAttribute('height', svg.clientHeight)
      clone.setAttribute('style', 'font-family: system-ui, sans-serif; background: #fff')
      downloadText('grundriss.svg', new XMLSerializer().serializeToString(clone), 'image/svg+xml')
    } else {
      const canvas = document.querySelector('.view3d canvas')
      if (canvas) download('raum-3d.png', canvas.toDataURL('image/png'))
    }
  }
  const allLocked = ['rooms', 'fixtures', 'connections'].every((k) => plan[k].every((i) => i.locked)) && plan.fixtures.length > 0

  return (
    <header className="toolbar">
      <strong className="logo">📐 Raum-Planer</strong>
      <div className="tabs">
        {s.variants.map((v) => (
          <button
            key={v.id}
            className={v.id === s.activeVariant ? 'on' : ''}
            onClick={() => s.setActiveVariant(v.id)}
            onDoubleClick={async () => {
              const name = await promptAsk('Name der Variante', v.name)
              if (name) s.renameVariant(v.id, name)
            }}
            title="Doppelklick zum Umbenennen"
          >
            {v.name}
          </button>
        ))}
        <button onClick={s.duplicateVariant} title="Aktuelle Variante kopieren (z. B. Bestand → Neu)">
          + Variante
        </button>
        {s.variants.length > 1 && (
          <button className="ghost" onClick={async () => (await confirmAsk('Variante löschen?', 'Löschen', true)) && s.removeVariant(s.activeVariant)} title="Aktuelle Variante löschen">
            🗑
          </button>
        )}
      </div>
      <div className="tabs">
        <button onClick={s.undo} disabled={!s.past.length} title="Rückgängig (Strg+Z)">
          ↶
        </button>
        <button onClick={s.redo} disabled={!s.future.length} title="Wiederholen (Strg+Y)">
          ↷
        </button>
      </div>
      <div className="tabs">
        {[
          ['2d', 'Grundriss'],
          ['split', '2D + 3D'],
          ['3d', '3D'],
        ].map(([k, n]) => (
          <button key={k} className={s.view === k ? 'on' : ''} onClick={() => s.setView(k)}>
            {n}
          </button>
        ))}
        {s.view !== '2d' && (
          <select value={s.wallMode} onChange={(e) => s.setWallMode(e.target.value)} title="Wände in 3D">
            <option value="auto">Wände: automatisch</option>
            <option value="full">Wände: alle</option>
            <option value="low">Wände: niedrig</option>
          </select>
        )}
        <button className={s.showLabels ? 'on' : ''} onClick={() => s.toggle('showLabels')}>
          Beschriftung
        </button>
        <button className={s.showDims ? 'on' : ''} onClick={() => s.toggle('showDims')}>
          Maße
        </button>
        <button className={allLocked ? 'on' : ''} onClick={() => s.lockAll(!allLocked)} title="Alle Räume, Möbel, Anschlüsse und Flächen fixieren bzw. lösen">
          {allLocked ? '🔒 Alles fixiert' : '🔓 Alles fixieren'}
        </button>
      </div>
      <div className="tabs right">
        <button onClick={screenshot} title="2D: Grundriss als SVG · 3D: Bild als PNG">
          Bild speichern
        </button>
        <button onClick={() => downloadText('materialliste.csv', materialCsv(plan), 'text/csv;charset=utf-8')} title="Fliesen, Estrich, Anschlüsse und Objekte als Tabelle">
          Materialliste
        </button>
        <button onClick={saveJson}>Exportieren</button>
        <button onClick={() => fileInput.current.click()}>Öffnen…</button>
        <input ref={fileInput} type="file" accept="application/json" hidden onChange={(e) => e.target.files[0] && loadJson(e.target.files[0])} />
        <button
          className="ghost"
          onClick={async () => {
            const r = await ask('Was möchtest du anlegen? Rückgängig ist danach mit Strg+Z möglich.', {
              title: 'Neues Projekt',
              buttons: [
                { label: 'Abbrechen', value: null },
                { label: 'Beispiel laden', value: 'example' },
                { label: 'Leeres Projekt', value: 'empty', primary: true },
              ],
            })
            if (!r.value) return
            s.resetProject(r.value === 'example')
            setTimeout(() => {
              window.dispatchEvent(new Event('plan:fit'))
              window.dispatchEvent(new Event('plan:fit3d'))
            }, 50)
          }}
        >
          Neu
        </button>
      </div>
    </header>
  )
}

export default function App() {
  const view = useStore((s) => s.view)
  useEffect(() => {
    const onKey = (e) => {
      if (['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return
      const st = useStore.getState()
      const mod = e.ctrlKey || e.metaKey
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        if (e.shiftKey) st.redo()
        else st.undo()
        return
      }
      if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault()
        st.redo()
        return
      }
      if (st.tool !== 'select') return
      const sel = st.selected
      if (e.key === 'Escape') st.select(null)
      if (!sel) return
      const coll = { room: 'rooms', fixture: 'fixtures', conn: 'connections', tile: 'tileAreas', screed: 'screedZones' }[sel.kind]
      const item = st.plan()[coll]?.find((i) => i.id === sel.id)
      if (!item) return
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault()
        if (sel.kind === 'room' && !item.locked) confirmAsk(`Raum „${item.name}“ löschen?`, 'Löschen', true).then((ok) => ok && st.removeItem(sel.kind, sel.id))
        else st.removeItem(sel.kind, sel.id)
      } else if ((e.key === 'r' || e.key === 'R') && sel.kind === 'fixture') st.rotateFixture(sel.id, e.shiftKey ? -90 : 90)
      else if (e.key === 'l' || e.key === 'L') st.updateItem(sel.kind, sel.id, { locked: !item.locked })
      else if (mod && e.key.toLowerCase() === 'd') {
        e.preventDefault()
        st.duplicateItem(sel.kind, sel.id)
      } else if (e.key.startsWith('Arrow') && !item.locked) {
        e.preventDefault()
        const step = e.shiftKey ? 10 : 1
        const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key]
        st.translateItem(sel.kind, sel.id, d[0], d[1])
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div className="app">
      <Toolbar />
      <div className="main">
        <Sidebar />
        <div className={'viewport view-' + view}>
          {view !== '3d' && <Plan2D />}
          {view !== '2d' && (
            <div className="view3d">
              <Scene />
            </div>
          )}
        </div>
      </div>
      <DialogHost />
    </div>
  )
}
