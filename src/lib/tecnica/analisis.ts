// Del recorrido de la barra y los puntos del cuerpo a las repeticiones de la serie, sus medidas y sus comprobaciones.
// Puro, para probarlo. La barra manda en repeticiones, pausa, recorrido y velocidad; el cuerpo, en los ángulos.
//
// Qué NO juzga, a propósito: la profundidad de la sentadilla (el detector coloca la cadera algo alta y en el paralelo
// justo se equivoca), dónde toca la barra en el pecho y si la espalda va recta. Salen como «míralo tú».
// Los límites son provisionales y orientativos: se ajustaron con pocos vídeos.
import type { AnalisisGuardado, Barra, Cuerpo, FotogramaCuerpo, PuntoCuerpo, TipoLevantamiento } from './tipos'

export type EstadoComprobacion = 'ok' | 'aviso' | 'mal' | 'info'
/** `en`: fotograma en el que se cierra (las comprobaciones se van completando durante la repetición). */
export interface Comprobacion { texto: string; valor: string; estado: EstadoComprobacion; en: number; consejo?: string; bien?: string }

export interface Repeticion {
  n: number
  ini: number; toca: number; fondo: number; despegue: number; arranque: number; casi: number; arriba: number; cierre: number // fotogramas
  recorrido: number   // cm
  bajada: number; pausa: number; subida: number // s
  velocidad: number; pico: number // m/s en la subida
  desvio: number      // cm en horizontal durante la subida
  menos: number       // cm de recorrido menos que la mejor de la serie
  perdida: number     // 0..1 de velocidad frente a la mejor
  checks: Comprobacion[]
  nota: number
}

export interface MedidasCuerpo { torso: number; rodilla: number; cadera: number; codo: number; antebrazo: number; sobreHombro: number; despega: number }
export type Lado = { H: number; O: number; M: number; C: number; R: number; T: number } // hombro, codo, mano, cadera, rodilla, tobillo

export interface Analisis {
  tipo: TipoLevantamiento
  t: number[]; alto: number[]; lateral: number[] // cm
  velocidad: number[]                            // m/s, positivo hacia arriba
  fase: string[]
  poses: FotogramaCuerpo[]; medidas: MedidasCuerpo[]; lado: Lado
  reps: Repeticion[]
  barra: Barra
}

export const FASES: Record<TipoLevantamiento, string[]> = {
  sentadilla: ['baja', 'abajo', 'sube', 'arriba'], banca: ['baja', 'pausa', 'sube', 'arriba'], muerto: ['suelo', 'sube', 'arriba', 'baja'],
}
const DISCO_CM = 45

const mediana = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0 }
const media = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length
const suave = (xs: number[], r: number) => xs.map((_, i) => media(xs.slice(Math.max(0, i - r), i + r + 1)))
type P3 = { x: number; y: number; z: number }
function angulo(a: P3, b: P3, c: P3): number {
  const u = [a.x - b.x, a.y - b.y, a.z - b.z], v = [c.x - b.x, c.y - b.y, c.z - b.z]
  const p = u[0] * v[0] + u[1] * v[1] + u[2] * v[2]
  return Math.acos(Math.max(-1, Math.min(1, p / (Math.hypot(...u) * Math.hypot(...v) + 1e-9)))) * 180 / Math.PI
}

/** Mediana de 3 y media de 5 en cada punto: quita los saltos del detector sin retrasar el movimiento. */
export function suavizarCuerpo(frames: FotogramaCuerpo[]): FotogramaCuerpo[] {
  const f = frames.filter(x => x.lm.length && x.w.length)
  const out = f.map(x => ({ t: x.t, lm: x.lm.map(q => ({ ...q })), w: x.w.map(q => ({ ...q })) }))
  for (const s of ['lm', 'w'] as const) for (let k = 11; k < 29; k++) for (const e of ['x', 'y', 'z'] as const) {
    const v = f.map(x => x[s][k][e])
    const m = v.map((_, i) => mediana(v.slice(Math.max(0, i - 1), i + 2)))
    m.forEach((_, i) => { out[i][s][k][e] = media(m.slice(Math.max(0, i - 2), i + 3)) })
  }
  return out
}

function interpolar(f: FotogramaCuerpo[], t: number): FotogramaCuerpo {
  let i = f.findIndex(q => q.t >= t)
  if (i < 0) i = f.length - 1
  if (i < 1) return { ...f[0], t }
  const p = f[i - 1], q = f[i], k = Math.min(1, Math.max(0, (t - p.t) / (q.t - p.t || 1)))
  const mezcla = (u: PuntoCuerpo, v: PuntoCuerpo): PuntoCuerpo => ({ x: u.x + (v.x - u.x) * k, y: u.y + (v.y - u.y) * k, z: u.z + (v.z - u.z) * k, visibility: v.visibility })
  return { t, lm: p.lm.map((u, j) => mezcla(u, q.lm[j])), w: p.w.map((u, j) => mezcla(u, q.w[j])) }
}

/** Analiza una serie. Lanza un error con un texto para el usuario si no hay con qué. */
export function analizarSerie(tipo: TipoLevantamiento, cuerpo: Cuerpo, barra: Barra): Analisis {
  const f = suavizarCuerpo(cuerpo.frames)
  if (f.length < 8) throw new Error('No se ve bien a la persona en el vídeo. Graba de lado y de cuerpo entero.')
  const { fps } = barra, n = barra.pts.length, cm = DISCO_CM / barra.d, seg = (s: number) => Math.max(1, Math.round(s * fps))
  const t = barra.pts.map(p => p.t)
  const y = suave(barra.pts.map(p => -p.y * cm), seg(.06)), x = suave(barra.pts.map(p => p.x * cm), seg(.06))
  const orden = [...y].sort((a, b) => a - b), q = (p: number) => orden[Math.floor((n - 1) * p)]
  const bajo = q(.03), rango = q(.97) - bajo
  if (rango < 15) throw new Error('La barra casi no se mueve en ese tramo. Comprueba el inicio, el final y que has tocado el disco.')
  const h = y.map(v => (v - bajo) / rango)
  const dv = seg(.1)
  const vel = y.map((_, i) => { const p = Math.max(0, i - dv), r = Math.min(n - 1, i + dv); return (y[r] - y[p]) / 100 / (t[r] - t[p] || 1) })

  // ── Cuerpo: lado que mejor se ve y medidas en cada fotograma ──
  const ve = (ks: number[]) => f.reduce((z, p) => z + ks.reduce((u, k) => u + p.lm[k].visibility, 0), 0)
  const izq = ve([11, 13, 15, 23, 25, 27]) >= ve([12, 14, 16, 24, 26, 28])
  const L: Lado = izq ? { H: 11, O: 13, M: 15, C: 23, R: 25, T: 27 } : { H: 12, O: 14, M: 16, C: 24, R: 26, T: 28 }
  const poses = t.map(s => interpolar(f, s))
  const px = (p: FotogramaCuerpo, k: number) => ({ x: p.lm[k].x * cuerpo.ancho, y: p.lm[k].y * cuerpo.alto, z: 0 })
  const caderaBase = mediana(poses.map(p => px(p, L.C).y))
  const haciaCabeza = Math.sign(mediana(poses.map(p => p.lm[L.H].x - p.lm[L.C].x))) || 1
  const medio = (p: FotogramaCuerpo, a: number, b: number) => ({ x: (p.w[a].x + p.w[b].x) / 2, y: (p.w[a].y + p.w[b].y) / 2, z: (p.w[a].z + p.w[b].z) / 2 })
  const medidas = poses.map((p): MedidasCuerpo => {
    const hs = medio(p, 11, 12), cs = medio(p, 23, 24), ho = px(p, L.H), co = px(p, L.O), ma = px(p, L.M), ca = px(p, L.C)
    return {
      torso: Math.atan2(Math.hypot(hs.x - cs.x, hs.z - cs.z), cs.y - hs.y) * 180 / Math.PI,
      rodilla: angulo(p.w[L.C], p.w[L.R], p.w[L.T]), cadera: angulo(p.w[L.H], p.w[L.C], p.w[L.R]),
      codo: angulo(ho, co, ma), antebrazo: Math.atan2(Math.abs(ma.x - co.x), Math.abs(ma.y - co.y)) * 180 / Math.PI,
      sobreHombro: (ma.x - ho.x) * haciaCabeza * cm, despega: Math.max(0, (caderaBase - ca.y) * cm),
    }
  })

  // ── Fases, sin parpadeos de menos de 0,2 s ──
  const quieta = (i: number) => h[i] > .5 ? 'arriba' : tipo === 'sentadilla' ? 'abajo' : tipo === 'banca' ? 'pausa' : 'suelo'
  const fase = vel.map((v, i) => Math.abs(v) < .07 ? quieta(i) : v > 0 ? 'sube' : 'baja')
  for (let i = 1; i < n; i++) if (fase[i] !== fase[i - 1]) {
    let j = i
    while (j < n && fase[j] === fase[i]) j++
    if (j - i < seg(.2)) for (let k = i; k < j; k++) fase[k] = fase[i - 1]
  }

  // ── Repeticiones: cada subida completa desde abajo hasta arriba ──
  const subidas: number[] = []
  let abajo = false
  for (let i = 0; i < n; i++) {
    if (h[i] < .25) abajo = true
    else if (abajo && h[i] > .8) { let k = i; while (k + 1 < n && y[k + 1] > y[k] + .6 / fps) k++; subidas.push(k); abajo = false; i = k }
  }
  if (!subidas.length) throw new Error('No he encontrado ninguna repetición completa en ese tramo.')

  const reps = subidas.map((arriba, j): Repeticion => {
    const desde = j ? subidas[j - 1] : 0
    let fondo = desde
    for (let i = desde; i <= arriba; i++) if (y[i] < y[fondo]) fondo = i
    let despegue = fondo
    for (let i = fondo; i <= arriba; i++) if (y[i] < y[fondo] + 2) despegue = i
    // Llega abajo cuando deja de bajar deprisa cerca del punto más bajo: en la pausa la barra puede hundirse despacio
    const w = seg(.2)
    let toca = fondo
    while (toca > desde + w && y[toca - 1] < y[fondo] + 6 && (y[toca - w] - y[toca]) / .2 < 8) toca--
    // En peso muerto el disco puede salirse por abajo del encuadre: se mide desde que se ve entero
    let arranque = despegue
    if (tipo === 'muerto') while (arranque < arriba && barra.pts[arranque].y > cuerpo.alto - barra.d * .3) arranque++
    let casi = arranque // 95 % del recorrido: no cuenta el bloqueo, casi quieto
    while (casi < arriba && y[casi] < y[arranque] + (y[arriba] - y[arranque]) * .95) casi++
    let ini = despegue
    if (tipo !== 'muerto') { ini = fondo; while (ini > desde && !(h[ini] > .75 && vel[ini] > -.08)) ini-- }
    const tramo = x.slice(arranque, casi + 1)
    return {
      n: j + 1, ini, toca, fondo, despegue, arranque, casi, arriba, cierre: Math.min(n - 1, arriba + seg(.2)),
      recorrido: y[arriba] - y[fondo], bajada: t[toca] - t[ini], pausa: t[despegue] - t[toca], subida: t[casi] - t[arranque],
      velocidad: (y[casi] - y[arranque]) / 100 / Math.max(.05, t[casi] - t[arranque]), pico: Math.max(...vel.slice(arranque, casi + 1)),
      desvio: Math.max(...tramo) - Math.min(...tramo), menos: 0, perdida: 0, checks: [], nota: 100,
    }
  })
  const maxR = Math.max(...reps.map(r => r.recorrido)), maxV = Math.max(...reps.map(r => r.velocidad))
  for (const r of reps) {
    r.menos = maxR - r.recorrido; r.perdida = 1 - r.velocidad / maxV
    r.checks = comprobar(tipo, r, medidas, n, seg)
    r.nota = notaHasta(r, n)!
  }
  return { tipo, t, alto: y, lateral: x, velocidad: vel, fase, poses, medidas, lado: L, reps, barra }
}

function comprobar(tipo: TipoLevantamiento, r: Repeticion, medidas: MedidasCuerpo[], n: number, seg: (s: number) => number): Comprobacion[] {
  const out: Comprobacion[] = []
  const cm = (v: number) => `${Math.round(v)} cm`, sg = (v: number) => `${v.toFixed(1).replace('.', ',')} s`, gr = (v: number) => `${Math.round(v)}°`
  const add = (texto: string, v: number, valor: string, ok: number, aviso: number, consejo: string, bien: string, en: number, mejor: 'menos' | 'mas') => {
    const bueno = (lim: number) => mejor === 'menos' ? v <= lim : v >= lim
    out.push({ texto, valor, estado: bueno(ok) ? 'ok' : bueno(aviso) ? 'aviso' : 'mal', en, consejo, bien })
  }
  const m = (k: keyof MedidasCuerpo, i: number, s = .13) => mediana(medidas.slice(Math.max(0, i - seg(s)), i + seg(s) + 1).map(q => q[k]))
  const maxArriba = (k: keyof MedidasCuerpo) => Math.max(...medidas.slice(Math.max(0, r.arriba - seg(.1)), Math.min(n, r.arriba + seg(.3))).map(q => q[k]))
  const tercio = r.arranque + Math.round((r.casi - r.arranque) * .3), seVence = Math.max(0, medidas[tercio].torso - medidas[r.despegue].torso)
  const igual = (v: number) => v < 1 ? 'igual' : `−${cm(v)}`

  if (tipo === 'sentadilla') {
    add('Baja como la mejor', r.menos, igual(r.menos), 3.5, 8, `Baja un poco más: ${cm(r.menos)} menos que su mejor repetición`, 'Buen recorrido', r.despegue, 'menos')
    add('Bajada controlada', r.bajada, sg(r.bajada), .8, .5, 'Bajar más despacio, sin dejarse caer', 'Baja con control', r.toca, 'mas')
    add('Barra en línea recta', r.desvio, cm(r.desvio), 6, 10, 'Mantener la barra sobre el centro del pie', 'La barra sube recta', r.casi, 'menos')
    add('Pecho y cadera a la vez', seVence, gr(seVence), 10, 16, 'Que la cadera no suba antes que el pecho', 'Pecho y cadera suben a la vez', tercio, 'menos')
    add('Rodillas estiradas arriba', maxArriba('rodilla'), gr(maxArriba('rodilla')), 150, 140, 'Terminar de estirar las rodillas', 'Buen bloqueo', r.cierre, 'mas')
    out.push({ texto: 'Profundidad', valor: 'míralo tú', estado: 'info', en: r.cierre })
  } else if (tipo === 'banca') {
    const sh = m('sobreHombro', r.casi), desp = Math.max(...medidas.slice(r.arranque, r.casi + 1).map(q => q.despega))
    add('Bajada controlada', r.bajada, sg(r.bajada), .8, .5, 'Bajar la barra más despacio', 'Baja con control', r.toca, 'mas')
    add('Antebrazo vertical abajo', m('antebrazo', r.despegue), gr(m('antebrazo', r.despegue)), 20, 30, 'Muñeca justo encima del codo al bajar', 'Antebrazo bien colocado', r.despegue, 'menos')
    add('Pausa en el pecho', r.pausa, sg(r.pausa), .5, .2, 'Parar un momento en el pecho', 'Pausa clara en el pecho', Math.min(n - 1, r.despegue + seg(.1)), 'mas')
    add('Acaba sobre el hombro', Math.abs(sh), cm(Math.abs(sh)), 6, 12, sh > 0 ? 'Terminar más hacia el pecho, sobre el hombro' : 'Terminar más atrás, sobre el hombro', 'Termina sobre el hombro', r.cierre, 'menos')
    add('Codos estirados arriba', maxArriba('codo'), gr(maxArriba('codo')), 160, 150, 'Estirar los codos del todo', 'Codos bien bloqueados', r.cierre, 'mas')
    add('Cadera en el banco', desp, cm(desp), 3, 6, 'No despegar la cadera del banco', 'Cadera pegada al banco', r.casi, 'menos')
    add('Recorrido completo', r.menos, igual(r.menos), 3.5, 8, 'Completar el recorrido', 'Recorrido completo', r.cierre, 'menos')
    out.push({ texto: 'Dónde toca la barra', valor: 'míralo tú', estado: 'info', en: r.cierre })
  } else {
    const p = r.perdida * 100
    add('Barra en línea recta', r.desvio, cm(r.desvio), 6, 10, 'Llevar la barra pegada a las piernas', 'La barra sube recta', r.casi, 'menos')
    add('Cadera no se adelanta', seVence, gr(seVence), 10, 16, 'Que la cadera no suba antes que la barra', 'Empuja con las piernas', tercio, 'menos')
    add('Rodillas estiradas arriba', maxArriba('rodilla'), gr(maxArriba('rodilla')), 160, 150, 'Terminar de estirar las rodillas', 'Buen bloqueo', r.cierre, 'mas')
    add('Cadera extendida arriba', maxArriba('cadera'), gr(maxArriba('cadera')), 155, 145, 'Terminar con la cadera delante', 'Buen bloqueo', r.cierre, 'mas')
    add('Mantiene la velocidad', p, p < 1 ? 'la mejor' : `−${Math.round(p)} %`, 20, 40, `Más lenta: −${Math.round(p)} % frente a su mejor`, 'Velocidad estable', r.cierre, 'menos')
    out.push({ texto: 'Espalda recta', valor: 'míralo tú', estado: 'info', en: r.cierre })
  }
  return out
}

/** Nota (0-100) con lo comprobado hasta el fotograma `i`; null si aún no hay nada comprobado. Aviso −8, mal −20. */
export function notaHasta(r: Pick<Repeticion, 'checks'>, i: number): number | null {
  const c = r.checks.filter(q => q.estado !== 'info' && i >= q.en)
  return c.length ? Math.max(0, 100 - c.reduce((s, q) => s + (q.estado === 'aviso' ? 8 : q.estado === 'mal' ? 20 : 0), 0)) : null
}

/** Lo que más conviene corregir de una repetición, o null si va todo bien. */
export function peorAviso(r: Pick<Repeticion, 'checks'>): Comprobacion | null {
  return r.checks.find(q => q.estado === 'mal') ?? r.checks.find(q => q.estado === 'aviso') ?? null
}

/** La repetición que toca en el fotograma `i`. */
export function repEn(a: Pick<Analisis, 'reps'>, i: number): number {
  const k = a.reps.findIndex((_, j) => i < (a.reps[j + 1]?.ini ?? Infinity))
  return k < 0 ? a.reps.length - 1 : k
}

/** Lo que se guarda: solo números. */
export function aGuardar(a: Analisis, fecha: string): AnalisisGuardado {
  const r1 = (v: number) => Math.round(v * 10) / 10
  return {
    fecha, tipo: a.tipo,
    reps: a.reps.map(r => ({
      n: r.n, nota: r.nota, velocidad: Math.round(r.velocidad * 100) / 100, recorrido: Math.round(r.recorrido),
      ...(a.tipo === 'banca' ? { pausa: r1(r.pausa) } : {}), ...(peorAviso(r) ? { aviso: peorAviso(r)!.consejo } : {}),
    })),
  }
}
