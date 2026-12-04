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

function buildPrompt(images) {
  const types = CATALOG.map((c) => `- ${c.type}: ${c.name} (Standard ${c.w}×${c.d}×${c.h} cm)`).join('\n')
  const list = images.map((img, i) => `Bild ${i + 1}: Dateiname "${img.name}"`).join('\n')
  return `Du hilfst bei der Planung einer Badsanierung. Die angehängten Bilder zeigen dasselbe Badezimmer: Fotos und/oder handgezeichnete Skizzen bzw. Grundrisse, eventuell mit Maßangaben.

${list}

Aufgabe: Leite einen rechteckigen Grundriss und die vorhandenen Einrichtungsgegenstände ab.
- Nutze eingezeichnete Maße, wenn vorhanden (Angaben in m, cm oder mm in cm umrechnen). Sonst schätze anhand von Standardgrößen (Fliesen meist 30×60 oder 60×60 cm, WC ca. 37 cm breit, Tür meist 80 cm, Raumhöhe meist 250 cm).
- Koordinatensystem in der Draufsicht: Ursprung = linke obere Ecke des Raums. x läuft nach rechts (0 bis width), z nach unten (0 bis length). Bei einem Foto: wähle die Wand gegenüber der Kamera als obere Wand (z = 0).
- x und z sind der MITTELPUNKT der Grundfläche des Objekts in cm.
- rot gibt an, an welcher Wand das Objekt mit dem Rücken steht: 0 = obere Wand (schaut nach unten), 1 = linke Wand (schaut nach rechts), 2 = untere Wand (schaut nach oben), 3 = rechte Wand (schaut nach links).
- w = Breite entlang der Wand, d = Tiefe in den Raum (cm). Bei Türen und Fenstern d = 4.
- Erlaubte Typen:
${types}
Ignoriere Dinge, die zu keinem Typ passen (oder nenne sie in notes).

Antworte NUR mit JSON in genau dieser Form:
{"room":{"width":220,"length":300,"height":250},"fixtures":[{"type":"wc","x":40,"z":28,"rot":0,"w":37,"d":55}],"floorplanImage":1,"confidence":"mittel","notes":"Kurze Hinweise auf Deutsch, was unsicher ist"}
floorplanImage = Nummer des Bildes, das eine Draufsicht/Grundriss-Skizze ist, sonst null. confidence = "hoch", "mittel" oder "niedrig".`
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

export async function analyzeImages(images, { signal } = {}) {
  const imgs = images.slice(-5) // höchstens die letzten 5 Bilder
  const prompt = buildPrompt(imgs)
  const mode = await aiMode()
  if (!mode) throw new Error('Keine Bilderkennung verfügbar. Lokal bitte einen Anthropic-API-Key hinterlegen.')
  let result
  if (mode === 'claude') {
    const sample = await getSample()
    const lim = await sample.limits()
    try {
      result = await sample.json(prompt, { images: imgs.slice(-lim.images.maxCount).map((i) => dataUrlToBlob(i.dataUrl)), signal, cache: false })
    } catch (e) {
      if (e?.code === 'cancelled') throw e
      throw new Error(ERR[e?.code] || e?.message || 'Bilderkennung fehlgeschlagen.')
    }
  } else {
    result = await viaApi(imgs, prompt, signal)
  }
  return normalize(result, imgs)
}

const num = (v, def, min, max) => {
  const n = Number(v)
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def
}

// Antwort prüfen und auf sinnvolle Werte begrenzen.
export function normalize(r, imgs) {
  const room = {
    width: Math.round(num(r?.room?.width, 220, 80, 1500)),
    length: Math.round(num(r?.room?.length, 300, 80, 1500)),
    height: Math.round(num(r?.room?.height, 250, 180, 400)),
  }
  const types = new Set(CATALOG.map((c) => c.type))
  const fixtures = (Array.isArray(r?.fixtures) ? r.fixtures : [])
    .filter((f) => types.has(f?.type))
    .slice(0, 30)
    .map((f) => ({
      type: f.type,
      x: num(f.x, room.width / 2, 0, room.width),
      z: num(f.z, room.length / 2, 0, room.length),
      rot: Math.round(num(f.rot, 0, 0, 3)),
      w: f.w != null ? Math.round(num(f.w, 60, 2, 400)) : undefined,
      d: f.d != null ? Math.round(num(f.d, 50, 2, 400)) : undefined,
    }))
  const fpIdx = Number(r?.floorplanImage)
  const floorplanImageId = Number.isInteger(fpIdx) && imgs[fpIdx - 1] ? imgs[fpIdx - 1].id : null
  return {
    room,
    fixtures,
    floorplanImageId,
    confidence: typeof r?.confidence === 'string' ? r.confidence.slice(0, 20) : '',
    notes: typeof r?.notes === 'string' ? r.notes.slice(0, 600) : '',
  }
}
