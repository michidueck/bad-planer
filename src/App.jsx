import { useEffect, useRef } from 'react'
import Scene from './components/Scene'
import Sidebar from './components/Sidebar'
import { useStore } from './store'

function download(name, href) {
  const a = document.createElement('a')
  a.href = href
  a.download = name
  a.click()
}

function Toolbar() {
  const s = useStore()
  const fileInput = useRef()

  const saveJson = () => {
    const blob = new Blob([JSON.stringify(s.exportProject())], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    download('bad-planung.json', url)
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  const loadJson = async (file) => {
    try {
      s.importProject(JSON.parse(await file.text()))
    } catch (e) {
      alert('Datei konnte nicht geladen werden: ' + e.message)
    }
  }
  const screenshot = () => {
    const canvas = document.querySelector('.viewport canvas')
    if (canvas) download('bad-ansicht.png', canvas.toDataURL('image/png'))
  }

  return (
    <header className="toolbar">
      <strong className="logo">🛁 Bad-Planer</strong>
      <div className="tabs">
        {s.variants.map((v) => (
          <button
            key={v.id}
            className={v.id === s.activeVariant ? 'on' : ''}
            onClick={() => s.setActiveVariant(v.id)}
            onDoubleClick={() => {
              const name = prompt('Name der Variante', v.name)
              if (name) s.renameVariant(v.id, name)
            }}
            title="Doppelklick zum Umbenennen"
          >
            {v.name}
          </button>
        ))}
        <button onClick={s.duplicateVariant} title="Aktuelle Variante kopieren (z. B. Bestand → Neu)">+ Variante</button>
        {s.variants.length > 1 && (
          <button className="ghost" onClick={() => confirm('Variante löschen?') && s.removeVariant(s.activeVariant)} title="Aktuelle Variante löschen">
            🗑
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
        <button className="ghost" onClick={() => confirm('Alles zurücksetzen?') && s.resetProject()}>Neu</button>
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
