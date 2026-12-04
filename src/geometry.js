// Alle Rechnungen in cm. Raum-Ursprung = Ecke oben links (Draufsicht), x nach rechts, z nach unten.
// rot = 0..3 (Vielfache von 90°). Bei rot 0 steht das Objekt mit dem Rücken an der Wand z=0
// und schaut Richtung +z.

export function footprint(f) {
  const swap = f.rot % 2 === 1
  const w = swap ? f.d : f.w
  const d = swap ? f.w : f.d
  return { x0: f.x - w / 2, x1: f.x + w / 2, z0: f.z - d / 2, z1: f.z + d / 2 }
}

export function frontDir(rot) {
  return [
    [0, 1],
    [1, 0],
    [0, -1],
    [-1, 0],
  ][rot % 4]
}

export function clearanceRect(f) {
  if (!f.clearance) return null
  const [dx, dz] = frontDir(f.rot)
  const cw = f.clearance.w
  const cd = f.clearance.d
  const frontDist = f.d / 2
  const cx = f.x + dx * (frontDist + cd / 2)
  const cz = f.z + dz * (frontDist + cd / 2)
  const w = dx === 0 ? cw : cd
  const d = dx === 0 ? cd : cw
  return { x0: cx - w / 2, x1: cx + w / 2, z0: cz - d / 2, z1: cz + d / 2 }
}

export function overlaps(a, b, eps = 0.5) {
  return a.x0 < b.x1 - eps && a.x1 > b.x0 + eps && a.z0 < b.z1 - eps && a.z1 > b.z0 + eps
}

export function inside(r, room, eps = 0.5) {
  return r.x0 >= -eps && r.z0 >= -eps && r.x1 <= room.width + eps && r.z1 <= room.length + eps
}

// Prüft Kollisionen und Bewegungsflächen. Gibt Liste von {level, text, ids}.
export function checkPlan(fixtures, room) {
  const issues = []
  const floorItems = fixtures.filter((f) => f.mount === 'floor')
  for (const f of fixtures) {
    if (!inside(footprint(f), room)) issues.push({ level: 'error', text: `${f.name} ragt aus dem Raum.`, ids: [f.id] })
  }
  for (let i = 0; i < floorItems.length; i++) {
    for (let j = i + 1; j < floorItems.length; j++) {
      const a = floorItems[i]
      const b = floorItems[j]
      // Unterschrank unter Waschtisch ist erlaubt
      const pair = [a.type, b.type].sort().join('+')
      if (pair === 'sink+vanity' || pair === 'doublesink+vanity') continue
      if (overlaps(footprint(a), footprint(b))) issues.push({ level: 'error', text: `${a.name} und ${b.name} überschneiden sich.`, ids: [a.id, b.id] })
    }
  }
  for (const f of fixtures) {
    const c = clearanceRect(f)
    if (!c) continue
    if (!inside(c, room)) {
      issues.push({ level: 'warn', text: `Bewegungsfläche vor ${f.name} (${f.clearance.w}×${f.clearance.d} cm) passt nicht in den Raum.`, ids: [f.id] })
      continue
    }
    for (const o of floorItems) {
      if (o.id === f.id) continue
      if (['vanity', 'sink', 'doublesink'].includes(o.type) && ['vanity', 'sink', 'doublesink'].includes(f.type)) continue
      if (overlaps(c, footprint(o))) issues.push({ level: 'warn', text: `${o.name} steht in der Bewegungsfläche vor ${f.name}.`, ids: [f.id, o.id] })
    }
  }
  return issues
}

export function snapToWalls(f, room, threshold = 12) {
  const fp = footprint(f)
  let { x, z } = f
  if (Math.abs(fp.x0) < threshold) x -= fp.x0
  if (Math.abs(fp.z0) < threshold) z -= fp.z0
  if (Math.abs(room.width - fp.x1) < threshold) x += room.width - fp.x1
  if (Math.abs(room.length - fp.z1) < threshold) z += room.length - fp.z1
  return { x, z }
}

export function clampIntoRoom(f, room) {
  const nf = { ...f }
  const fp = footprint(nf)
  if (fp.x0 < 0) nf.x -= fp.x0
  if (fp.z0 < 0) nf.z -= fp.z0
  if (fp.x1 > room.width) nf.x -= fp.x1 - room.width
  if (fp.z1 > room.length) nf.z -= fp.z1 - room.length
  return nf
}
