// Bilderkennung: Raummaße und Objekte aus Fotos/Skizzen ableiten.
// 1. In der Claude-Ansicht (Artifact) über die Plattform-Funktion `sample` (kein API-Key nötig).
// 2. Lokal (npm run dev) direkt über die Anthropic API mit eigenem API-Key.
import { CATALOG } from './catalog'

const API_MODEL = 'claude-sonnet-5-5'
const KEY_STORAGE = 'bad-planer-api-key'

export function getApiKey() {
  try {
    return localStorage.getItem(KEY_STORAGE) || ''
  } catch {
    return ''
  }
}
export function setApiKey(k) {
  try {
    k ? localStorage.setItem(KEY_STORAGE, k) : localStorage.removeItem(KEY_STORAGE)
  } catch {
    /* ignore */
  }
}

let samplePromise = null
export function getSample() {
  if (!samplePromise) {
    samplePromise = window.claude?.use ? window.claude.use('sample').catch(() => null) : Promise.resolve(null)
  }
  return samplePromise
}

// Welcher Weg steht zur Verfügung? 'claude' | 'api' | null
export async function aiMode() {
  const sample = await getSample()
  if (sample) {
    const lim = await sample.limits().catch(() => null)
    if (lim?.images) return 'claude'
  }
  return getApiKey() ? 'api' : null
}

function dataUrlToBlob(dataUrl) {
  const [head, b64] = dataUrl.split(',')
  const mime = head.match(/data:(.*?);/)?.[1] || 'image/jpeg'
  const bin = atob(b64)
  const arr = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i)
  return new Blob([arr], { type: mime })
}

const COORDS = `Koordinatensystem in der Draufsicht: Ursprung = linke obere Ecke des Raums. x läuft nach rechts (0 bis width), z nach unten (0 bis length). Alle Werte in cm.
- x und z sind der MITTELPUNKT der Grundfläche des Objekts.
- rot gibt an, an welcher Wand das Objekt mit dem Rücken steht: 0 = obere Wand (schaut nach unten), 1 = linke Wand (schaut nach rechts), 2 = untere Wand (schaut nach oben), 3 = rechte Wand (schaut nach links).
- w = Breite entlang der Wand, d = Tiefe in den Raum. Bei Türen und Fenstern d = 4.`

const imgList = (images, label) => images.map((img, i) => `${label} ${i + 1}: Dateiname "${img.name}"`).join('\n')

function sketchPrompt(images) {
  return `Du hilfst bei der Planung einer Badsanierung. Die angehängten Bilder sind Skizzen bzw. Grundrisse desselben Badezimmers (handgezeichnet oder als Plan), meist mit Maßangaben.

${imgList(images, 'Skizze')}

Aufgabe: Bestimme NUR den Grundriss: Raummaße (rechteckig) sowie Lage von Türen und Fenstern. Einrichtungsgegenstände (WC, Dusche usw.) werden separat aus Fotos erkannt, lass sie hier weg.
- Nutze die eingezeichneten Maße (m, cm oder mm in cm umrechnen). Fehlt ein Maß, schätze es aus den Proportionen der Skizze. Raumhöhe ohne Angabe: 250.
- Ist der Raum nicht rechteckig, nimm das umschließende Rechteck und erwähne das in notes.
- ${COORDS.replace(/\n/g, '\n- ')}
- Erlaubte Typen für openings: door (Tür, Standard 80 breit), window (Fenster, Standard 80 breit, Brüstung 110).

Antworte NUR mit JSON in genau dieser Form:
{"room":{"width":220,"length":300,"height":250},"openings":[{"type":"door","x":218,"z":160,"rot":3,"w":80,"d":4}],"floorplanImage":1,"confidence":"mittel","notes":"Kurze Hinweise auf Deutsch, was unsicher ist"}
floorplanImage = Nummer der Skizze, die den Grundriss am besten in Draufsicht zeigt. confidence = "hoch", "mittel" oder "niedrig".`
}

function photoPrompt(images, room, openings) {
  const types = CATALOG.filter((c) => c.type !== 'door' && c.type !== 'window')
    .map((c) => `- ${c.type}: ${c.name} (Standard ${c.w}×${c.d}×${c.h} cm)`)
    .join('\n')
  const ops = openings.length
    ? openings.map((o) => `- ${o.name} bei x=${Math.round(o.x)}, z=${Math.round(o.z)}, rot=${o.rot}, Breite ${o.w}`).join('\n')
    : '- keine bekannt'
  return `Du hilfst bei der Planung einer Badsanierung. Die angehängten Bilder sind Fotos desselben Badezimmers.

${imgList(images, 'Foto')}

Der Grundriss ist bereits bekannt: Raum ${room.width} cm breit (x), ${room.length} cm lang (z), ${room.height} cm hoch.
Türen und Fenster:
${ops}

Aufgabe: Erkenne die Einrichtungsgegenstände auf den Fotos und platziere sie in diesem Grundriss.
- Nutze Türen und Fenster als Orientierung, um zu bestimmen, an welcher Wand ein Objekt steht. Ohne Anhaltspunkt: die Wand gegenüber der Kamera ist die obere Wand (z = 0).
- Schätze Größen anhand von Standardmaßen und Fliesenformaten (meist 30×60 oder 60×60 cm). Jedes Objekt nur einmal, auch wenn es auf mehreren Fotos zu sehen ist.
- Objekte müssen vollständig im Raum liegen und dürfen sich nicht überschneiden (Unterschrank unter Waschtisch ist erlaubt).
- ${COORDS.replace(/\n/g, '\n- ')}
- Erlaubte Typen:
${types}
Ignoriere Dinge, die zu keinem Typ passen (oder nenne sie in notes).

Antworte NUR mit JSON in genau dieser Form:
{"fixtures":[{"type":"wc","x":40,"z":28,"rot":0,"w":37,"d":55}],"confidence":"mittel","notes":"Kurze Hinweise auf Deutsch, was unsicher ist"}
confidence = "hoch", "mittel" oder "niedrig".`
}

function parseJson(text) {
  try {
    return JSON.parse(text)
  } catch {
    const m = text.match(/[{[][\s\S]*[}\]]/)
    if (m) return JSON.parse(m[0])
    throw new Error('Antwort enthielt kein JSON')
  }
}

async function viaApi(images, prompt, signal) {
  const key = getApiKey()
  const content = [
    ...images.map((img) => ({
      type: 'image',
      source: { type: 'base64', media_type: img.dataUrl.match(/data:(.*?);/)?.[1] || 'image/jpeg', data: img.dataUrl.split(',')[1] },
    })),
    { type: 'text', text: prompt },
  ]
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    signal,
    headers: {
      'content-type': 'application/json',
      'x-api-key': key,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: JSON.stringify({ model: API_MODEL, max_tokens: 4000, messages: [{ role: 'user', content }] }),
  })
  if (!res.ok) throw new Error(`API-Fehler ${res.status}: ${(await res.text()).slice(0, 200)}`)
  const data = await res.json()
  return parseJson(data.content.filter((c) => c.type === 'text').map((c) => c.text).join(''))
}

const ERR = {
  not_granted: 'Die Bilderkennung wurde nicht erlaubt.',
  sampling_disabled: 'Claude ist für dieses Konto nicht verfügbar.',
  rate_limited: 'Zu viele Anfragen. Bitte später nochmal versuchen.',
  image_rejected: 'Ein Bild konnte nicht gelesen werden.',
  invalid_json: 'Die Antwort war nicht auswertbar. Bitte nochmal versuchen.',
  refused: 'Die Anfrage wurde abgelehnt.',
}

async function ask(images, prompt, signal) {
  const mode = await aiMode()
  if (!mode) throw new Error('Keine Bilderkennung verfügbar. Lokal bitte einen Anthropic-API-Key hinterlegen.')
  if (mode === 'api') return viaApi(images, prompt, signal)
  const sample = await getSample()
  const lim = await sample.limits()
  try {
    return await sample.json(prompt, { images: images.slice(-lim.images.maxCount).map((i) => dataUrlToBlob(i.dataUrl)), signal, cache: false })
  } catch (e) {
    if (e?.code === 'cancelled') throw e
    throw new Error(ERR[e?.code] || e?.message || 'Bilderkennung fehlgeschlagen.')
  }
}

const num = (v, def, min, max) => {
  const n = Number(v)
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def
}

function cleanFixtures(list, room, allowed) {
  return (Array.isArray(list) ? list : [])
    .filter((f) => allowed.has(f?.type))
    .slice(0, 30)
    .map((f) => ({
      type: f.type,
      x: num(f.x, room.width / 2, 0, room.width),
      z: num(f.z, room.length / 2, 0, room.length),
      rot: Math.round(num(f.rot, 0, 0, 3)),
      w: f.w != null ? Math.round(num(f.w, 60, 2, 400)) : undefined,
      d: f.d != null ? Math.round(num(f.d, 50, 2, 400)) : undefined,
    }))
}

const meta = (r) => ({
  confidence: typeof r?.confidence === 'string' ? r.confidence.slice(0, 20) : '',
  notes: typeof r?.notes === 'string' ? r.notes.slice(0, 600) : '',
})

// Skizzen → Raummaße, Türen, Fenster
export async function analyzeSketches(sketches, { signal } = {}) {
  const imgs = sketches.slice(-5)
  const r = await ask(imgs, sketchPrompt(imgs), signal)
  const room = {
    width: Math.round(num(r?.room?.width, 220, 80, 1500)),
    length: Math.round(num(r?.room?.length, 300, 80, 1500)),
    height: Math.round(num(r?.room?.height, 250, 180, 400)),
  }
  const fpIdx = Number(r?.floorplanImage)
  return {
    room,
    openings: cleanFixtures(r?.openings, room, new Set(['door', 'window'])),
    floorplanImageId: Number.isInteger(fpIdx) && imgs[fpIdx - 1] ? imgs[fpIdx - 1].id : imgs[0]?.id ?? null,
    ...meta(r),
  }
}

// Fotos → Einrichtungsgegenstände im bekannten Grundriss
export async function analyzePhotos(photos, room, openings, { signal } = {}) {
  const imgs = photos.slice(-5)
  const r = await ask(imgs, photoPrompt(imgs, room, openings), signal)
  const allowed = new Set(CATALOG.map((c) => c.type).filter((t) => t !== 'door' && t !== 'window'))
  return { fixtures: cleanFixtures(r?.fixtures, room, allowed), ...meta(r) }
}
