import { useEffect, useRef } from 'react'
import { create } from 'zustand'

// Eigene Rückfragen statt confirm()/prompt()/alert(): die Browser-Fenster sind in
// eingebetteten Ansichten (z. B. als Artefakt) gesperrt.
const useDialog = create(() => ({ current: null }))

// buttons: [{ label, value, primary?, danger? }], input: Startwert für ein Textfeld (optional)
export function ask(text, { title, buttons, input } = {}) {
  return new Promise((resolve) => {
    useDialog.setState({
      current: {
        title,
        text,
        input,
        buttons: buttons ?? [
          { label: 'Abbrechen', value: false },
          { label: 'OK', value: true, primary: true },
        ],
        resolve,
      },
    })
  })
}
export const confirmAsk = (text, okLabel = 'OK', danger = false) =>
  ask(text, { buttons: [{ label: 'Abbrechen', value: false }, { label: okLabel, value: true, primary: !danger, danger }] }).then((r) => r.value === true)
export const promptAsk = (text, value) => ask(text, { input: value ?? '' }).then((r) => (r.value === true ? r.input : null))
export const notify = (text) => ask(text, { buttons: [{ label: 'OK', value: true, primary: true }] })

export default function DialogHost() {
  const d = useDialog((s) => s.current)
  const inputRef = useRef()
  const okRef = useRef()
  const close = (value) => {
    d.resolve({ value, input: inputRef.current?.value })
    useDialog.setState({ current: null })
  }
  useEffect(() => {
    if (!d) return
    ;(inputRef.current ?? okRef.current)?.focus()
    inputRef.current?.select()
  }, [d])
  if (!d) return null
  const primary = d.buttons.find((b) => b.primary || b.danger) ?? d.buttons[d.buttons.length - 1]
  return (
    <div className="dlg-back" onPointerDown={(e) => e.target === e.currentTarget && close(false)}>
      <div
        className="dlg"
        role="dialog"
        aria-modal="true"
        onKeyDown={(e) => {
          e.stopPropagation()
          if (e.key === 'Escape') close(false)
          if (e.key === 'Enter' && d.input !== undefined) close(primary.value)
        }}
      >
        {d.title && <h3>{d.title}</h3>}
        <p>{d.text}</p>
        {d.input !== undefined && <input ref={inputRef} type="text" defaultValue={d.input} />}
        <div className="row end">
          {d.buttons.map((b, i) => (
            <button key={i} ref={b === primary ? okRef : undefined} className={b.danger ? 'danger-fill' : b.primary ? 'primary' : ''} onClick={() => close(b.value)}>
              {b.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
