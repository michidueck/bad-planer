import { useEffect, useRef, useState } from 'react'
import Scene from './components/Scene'
import Sidebar from './components/Sidebar'
import { useStore } from './store'

// In der Claude-Ansicht über die Download-Funktion der Plattform, sonst klassisch per Link.
async function saveFile(name, blob) {
  const dl = window.claude?.use ? await window.claude.use('downloads').catch(() => null) : null
  if (dl) {
    try {
      await dl.save({ filename: name, data: blob })
    } catch (e) {
      if (e?.code !== 'declined') console.warn('Download fehlgeschlagen', e)
    }
    return
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function Toolbar() {
  const s = useStore()
  const fileInput = useRef()
  const [editing, setEditing] = useState(null)
  const [armed, setArmed] = useState(null) // Zwei-Klick-Bestätigung statt confirm()
  const [msg, setMsg] = useState('')
  const twoClick = (key, fn) => {
    if (armed === key) {
      setArmed(null)
      fn()
    } else {
      setArmed(key)
      setTimeout(() => setArmed((a) => (a === key ? null : a)), 3000)
    }
  }

  const saveJson = () => {
    saveFile('bad-planung.json', new Blob([JSON.stringify(s.exportProject())], { type: 'application/json' }))
  }
  const loadJson = async (file) => {
    try {
      s.importProject(JSON.parse(await file.text()))
    } catch (e) {
      setMsg('Datei konnte nicht geladen werden: ' + e.message)
      setTimeout(() => setMsg(''), 5000)
    }
  }
  const screenshot = () => {
    const canvas = document.querySelector('.viewport canvas')
    canvas?.toBlob((b) => b && saveFile('bad-ansicht.png', b), 'image/png')
  }

  return (
    <header className="toolbar">
      <strong className="logo">🛁 Bad-Planer</strong>
      <div className="tabs">
        {s.variants.map((v) =>
          editing === v.id ? (
            <input
              key={v.id}
              className="rename"
              autoFocus
              defaultValue={v.name}
              onBlur={(e) => {
                if (e.target.value.trim()) s.renameVariant(v.id, e.target.value.trim())
                setEditing(null)
              }}
              onKeyDown={(e) => e.key === 'Enter' && e.target.blur()}
            />
          ) : (
          <button
            key={v.id}
            className={v.id === s.activeVariant ? 'on' : ''}
            onClick={() => s.setActiveVariant(v.id)}
            onDoubleClick={() => setEditing(v.id)}
            title="Doppelklick zum Umbenennen"
          >
            {v.name}
          </button>
          ),
        )}
        <button onClick={s.duplicateVariant} title="Aktuelle Variante kopieren (z. B. Bestand → Neu)">+ Variante</button>
        {s.variants.length > 1 && (
          <button className="ghost" onClick={() => twoClick('del', () => s.removeVariant(s.activeVariant))} title="Aktuelle Variante löschen">
            {armed === 'del' ? 'Wirklich löschen?' : '🗑'}
          </button>
        )}
      </div>
      <div className="tabs">
        {[
          ['3d', '3D'],
          ['top', 'Draufsicht'],
          ['inside', 'Innen'],
        ].map(([k, n]) => (
          <button key={k} className={s.view === k ? 'on' : ''} onClick={() => s.setView(k)}>
            {n}
          </button>
        ))}
        <button className={s.showLabels ? 'on' : ''} onClick={() => s.toggle('showLabels')}>Beschriftung</button>
      </div>
      <div className="tabs right">
        <button onClick={screenshot}>Bild speichern</button>
        <button onClick={saveJson}>Projekt exportieren</button>
        <button onClick={() => fileInput.current.click()}>Öffnen…</button>
        <input ref={fileInput} type="file" accept="application/json" hidden onChange={(e) => e.target.files[0] && loadJson(e.target.files[0])} />
        <button className="ghost" onClick={() => twoClick('reset', s.resetProject)}>
          {armed === 'reset' ? 'Wirklich alles neu?' : 'Neu'}
        </button>
        {msg && <span className="msg">{msg}</span>}
      </div>
    </header>
  )
}

export default function App() {
  useEffect(() => {
    const onKey = (e) => {
      if (['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return
      const st = useStore.getState()
      const id = st.selectedId
      if (e.key === 'Escape') st.select(null)
      if (!id) return
      if (e.key === 'Delete' || e.key === 'Backspace') st.removeFixture(id)
      else if (e.key === 'r' || e.key === 'R') st.rotateFixture(id)
      else if ((e.ctrlKey || e.metaKey) && e.key === 'd') {
        e.preventDefault()
        st.duplicateFixture(id)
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
        <div className="viewport">
          <Scene />
        </div>
      </div>
    </div>
  )
}
