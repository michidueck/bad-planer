import * as THREE from 'three'
import { useMemo, useEffect } from 'react'

// Fliesen-Textur für eine Fliesensorte. UV-Koordinaten der Geometrien sind in Metern,
// daher wiederholt sich die Textur alle w×h cm.
export function useTileTexture(tile) {
  const { color, grout, w, h, joint } = tile ?? { color: '#ddd', grout: '#aaa', w: 30, h: 30, joint: 3 }
  const tex = useMemo(() => {
    const px = 256
    const c = document.createElement('canvas')
    c.width = c.height = px
    const g = c.getContext('2d')
    g.fillStyle = grout
    g.fillRect(0, 0, px, px)
    const gx = Math.max(1.5, (px * ((joint || 3) / 10)) / w)
    const gz = Math.max(1.5, (px * ((joint || 3) / 10)) / h)
    g.fillStyle = color
    g.fillRect(gx / 2, gz / 2, px - gx, px - gz)
    const grd = g.createLinearGradient(0, 0, px, px)
    grd.addColorStop(0, 'rgba(255,255,255,0.08)')
    grd.addColorStop(1, 'rgba(0,0,0,0.06)')
    g.fillStyle = grd
    g.fillRect(gx / 2, gz / 2, px - gx, px - gz)
    const t = new THREE.CanvasTexture(c)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 8
    t.repeat.set(100 / w, 100 / h)
    return t
  }, [color, grout, w, h, joint])
  useEffect(() => () => tex.dispose(), [tex])
  return tex
}

// Rechteck in der XY-Ebene, UVs in Metern (Ursprung links unten).
export function planeMeters(w, h) {
  const g = new THREE.PlaneGeometry(w, h)
  const pos = g.attributes.position
  const uv = g.attributes.uv
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) + w / 2, pos.getY(i) + h / 2)
  uv.needsUpdate = true
  return g
}
