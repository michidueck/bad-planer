import * as THREE from 'three'
import { useMemo, useEffect } from 'react'

// Fliesen-Textur: eine Fliese mit Fuge, wird über die Fläche wiederholt.
export function useTileTexture(color, grout, tileCm, widthCm, heightCm) {
  const tex = useMemo(() => {
    const px = 256
    const c = document.createElement('canvas')
    c.width = c.height = px
    const g = c.getContext('2d')
    g.fillStyle = grout
    g.fillRect(0, 0, px, px)
    const gw = Math.max(2, Math.round(px * (0.3 / Math.max(tileCm, 5)))) // ca. 3 mm Fuge
    g.fillStyle = color
    g.fillRect(gw / 2, gw / 2, px - gw, px - gw)
    // leichte Struktur
    const grd = g.createLinearGradient(0, 0, px, px)
    grd.addColorStop(0, 'rgba(255,255,255,0.08)')
    grd.addColorStop(1, 'rgba(0,0,0,0.06)')
    g.fillStyle = grd
    g.fillRect(gw / 2, gw / 2, px - gw, px - gw)
    const t = new THREE.CanvasTexture(c)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 8
    return t
  }, [color, grout, tileCm])
  tex.repeat.set(widthCm / tileCm, heightCm / tileCm)
  tex.needsUpdate = true
  useEffect(() => () => tex.dispose(), [tex])
  return tex
}

const cache = new Map()
export function useImageTexture(dataUrl) {
  const tex = useMemo(() => {
    if (!dataUrl) return null
    if (cache.has(dataUrl)) return cache.get(dataUrl)
    const t = new THREE.TextureLoader().load(dataUrl)
    t.colorSpace = THREE.SRGBColorSpace
    cache.set(dataUrl, t)
    return t
  }, [dataUrl])
  return tex
}
