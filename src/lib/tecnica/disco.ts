// Sigue el disco de la barra por el vídeo. La barra se sigue por el disco y no por las manos porque de lado los discos
// las tapan; además un disco mide 45 cm, que da la escala. Puro: recibe fotogramas en gris, ya reducidos.
//
// Es una correlación normalizada dentro de un círculo. El disco cambia de aspecto con la perspectiva al subir y bajar,
// así que se guardan varias plantillas (las primeras pesan algo más, para no ir derivando poco a poco).

export interface PuntoDisco { x: number; y: number; s: number }

const MAX_PLANTILLAS = 10

export function seguirDisco(frames: Uint8Array[], W: number, H: number, i0: number, centro: { x: number; y: number }, radio: number, alcance = 10): PuntoDisco[] {
  const R = Math.max(6, Math.round(radio))
  const paso = R > 22 ? 2 : 1 // con discos grandes basta uno de cada dos puntos
  const mx: number[] = [], my: number[] = []
  for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) if (i * i + j * j <= R * R && (paso === 1 || (i + j) % 2 === 0)) { mx.push(i); my.push(j) }
  const n = mx.length

  const recortar = (q: Uint8Array, cx: number, cy: number) => {
    const T = new Float32Array(n), X0 = Math.round(cx), Y0 = Math.round(cy)
    for (let k = 0; k < n; k++) { const X = X0 + mx[k], Y = Y0 + my[k]; T[k] = X < 0 || Y < 0 || X >= W || Y >= H ? -1 : q[Y * W + X] }
    return T
  }
  // Parecido (-1..1). Lo que se sale de la imagen no cuenta; si se ve menos del 40 %, no vale
  const parecido = (q: Uint8Array, T: Float32Array, cx: number, cy: number) => {
    let m = 0, sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0
    for (let k = 0; k < n; k++) {
      const X = cx + mx[k], Y = cy + my[k], w = T[k]
      if (w < 0 || X < 0 || Y < 0 || X >= W || Y >= H) continue
      const u = q[Y * W + X]
      m++; sa += u; sb += w; saa += u * u; sbb += w * w; sab += u * w
    }
    return m < n * .4 ? -1 : (m * sab - sa * sb) / Math.sqrt((m * saa - sa * sa) * (m * sbb - sb * sb) + 1e-6)
  }
  const pico = (a: number, b: number, c: number) => { const den = a - 2 * b + c; return den ? Math.max(-.5, Math.min(.5, .5 * (a - c) / den)) : 0 }

  const plantillas = [recortar(frames[i0], centro.x, centro.y)]
  const out: PuntoDisco[] = new Array(frames.length)
  out[i0] = { x: centro.x, y: centro.y, s: 1 }

  const buscar = (i: number, prev: PuntoDisco, vx: number, vy: number): PuntoDisco => {
    const q = frames[i], px = Math.round(prev.x + vx), py = Math.round(prev.y + vy)
    let s = -2, x = px, y = py, T = plantillas[0]
    const probar = (X: number, Y: number) => plantillas.forEach((P, ti) => { const v = parecido(q, P, X, Y) - ti * .002; if (v > s) { s = v; x = X; y = Y; T = P } })
    // Primero de dos en dos y luego afinando alrededor: la cuarta parte de trabajo, importante en el móvil
    for (let Y = py - alcance; Y <= py + alcance; Y += 2) for (let X = px - alcance; X <= px + alcance; X += 2) probar(X, Y)
    const bx = x, by = y
    for (let Y = by - 1; Y <= by + 1; Y++) for (let X = bx - 1; X <= bx + 1; X++) if (X !== bx || Y !== by) probar(X, Y)
    const c = parecido(q, T, x, y)
    const fx = x + pico(parecido(q, T, x - 1, y), c, parecido(q, T, x + 1, y)), fy = y + pico(parecido(q, T, x, y - 1), c, parecido(q, T, x, y + 1))
    if (c < .9 && c > .6 && plantillas.length < MAX_PLANTILLAS) plantillas.push(recortar(q, fx, fy))
    return { x: fx, y: fy, s: c }
  }
  for (const dir of [1, -1]) {
    let p = out[i0], vx = 0, vy = 0
    for (let i = i0 + dir; i >= 0 && i < frames.length; i += dir) {
      const q = buscar(i, p, vx, vy)
      vx = (q.x - p.x) * .7; vy = (q.y - p.y) * .7
      out[i] = p = q
    }
  }
  return out
}

/**
 * ¿Se ha seguido bien? Falso si el disco se perdió en más de una quinta parte del vídeo. Con `suelo` (altura de la
 * imagen) no cuenta cuando está medio fuera por abajo: en peso muerto es lo normal si se graba cerca.
 */
export function seguimientoFiable(pts: { s: number; y?: number }[], suelo?: { alto: number; radio: number }): boolean {
  const dentro = suelo ? pts.filter(p => (p.y ?? 0) < suelo.alto - suelo.radio * .6) : pts
  return dentro.length >= pts.length * .15 && dentro.filter(p => p.s < .45).length < dentro.length * .2
}
