// Dibuja el análisis: el cuerpo y la barra sobre el vídeo, y el marcador completo (para el vídeo que se descarga).
import { FASES, notaHasta, peorAviso, repEn, type Analisis, type Comprobacion } from './analisis'
import { NOMBRE_LEVANTAMIENTO } from './tipos'

export const COLOR = { ok: '#8be08f', aviso: '#ffc24d', mal: '#ff6f61', info: '#c9b8ff', espera: 'rgba(255,255,255,.28)', barra: '#ffd9a0', vivo: '#f2b25c', tinta: '#10241a' }
const FUENTE = 'Outfit, ui-sans-serif, system-ui, sans-serif'
type Ctx = CanvasRenderingContext2D
const suave = (a = 1) => `rgba(255,255,255,${a})`

/** Fotograma del análisis que corresponde al segundo `t` del vídeo. */
export const fotogramaEn = (a: Analisis, t: number) => Math.max(0, Math.min(a.t.length - 1, Math.round((t - a.t[0]) * a.barra.fps)))

/** El vídeo con el cuerpo, la barra y los números en las articulaciones. `e`: escala; `ox`: recorte por la izquierda. */
export function pintarVideo(x: Ctx, a: Analisis, v: CanvasImageSource, i: number, W: number, H: number, e = 1, ox = 0) {
  const { tipo, lado: L, barra } = a, P = a.poses[i], g = Math.max(.55, H * e / 1350) // grosor según tamaño
  x.drawImage(v, -ox, 0, W * e, H * e)
  const q = (k: number): [number, number] => [P.lm[k].x * W * e - ox, P.lm[k].y * H * e]
  const b = (k: number): [number, number] => [barra.pts[k].x * e - ox, barra.pts[k].y * e]
  const texto = (s: string, X: number, Y: number, z: number, al: CanvasTextAlign = 'left', c = '#fff', w = 600) => { x.textAlign = al; x.font = `${w} ${z * g}px ${FUENTE}`; x.fillStyle = c; x.fillText(s, X, Y) }
  const puntos = (X0: number, Y0: number, X1: number, Y1: number) => { x.setLineDash([3 * g, 9 * g]); x.lineWidth = 3 * g; x.strokeStyle = suave(.75); x.beginPath(); x.moveTo(X0, Y0); x.lineTo(X1, Y1); x.stroke(); x.setLineDash([]) }
  x.lineJoin = x.lineCap = 'round'

  const k = repEn(a, i), r = a.reps[k], empezada = i >= r.ini
  if (tipo === 'banca') { const h = q(L.H); puntos(h[0], h[1], h[0], h[1] - 330 * g); texto('línea del hombro', h[0] + 8 * g, h[1] - 318 * g, 18) }
  if (tipo === 'sentadilla') { const h = q(L.R); puntos(h[0] - 260 * g, h[1], h[0] + 120 * g, h[1]); texto('altura de la rodilla', h[0] - 258 * g, h[1] + 26 * g, 18) }

  const trazo = tipo === 'banca' ? [L.M, L.O, L.H, L.C, L.R, L.T] : [L.H, L.C, L.R, L.T]
  x.shadowColor = 'rgba(0,0,0,.55)'; x.shadowBlur = 8; x.strokeStyle = COLOR.ok; x.lineWidth = 5 * g
  x.beginPath(); trazo.forEach((j, n) => n ? x.lineTo(...q(j)) : x.moveTo(...q(j))); x.stroke(); x.shadowBlur = 0
  for (const j of trazo) { x.beginPath(); x.arc(...q(j), 7 * g, 0, 7); x.fillStyle = COLOR.tinta; x.fill(); x.lineWidth = 3 * g; x.strokeStyle = '#fff'; x.stroke() }

  if (empezada) for (let j = r.ini; j <= i; j++) { x.beginPath(); x.arc(...b(j), 3.6 * g, 0, 7); x.fillStyle = j >= r.despegue && (tipo !== 'muerto' || j <= r.arriba) ? '#fff' : suave(.45); x.fill() }
  x.lineWidth = 5 * g; x.strokeStyle = COLOR.barra; x.beginPath(); x.arc(...b(i), 15 * g, 0, 7); x.stroke()

  const chapa = (n: number, j: number, dx: number, dy: number) => {
    const [X0, Y0] = q(j), X = X0 + dx * g, Y = Y0 + dy * g
    x.strokeStyle = COLOR.ok; x.lineWidth = 3 * g; x.beginPath(); x.moveTo(X0, Y0); x.lineTo(X, Y); x.stroke()
    x.beginPath(); x.arc(X, Y, 18 * g, 0, 7); x.fillStyle = COLOR.ok; x.fill(); texto(String(n), X, Y + 8 * g, 22, 'center', COLOR.tinta, 700)
  }
  if (tipo === 'banca') { chapa(1, L.O, -46, 10); chapa(2, L.M, -48, 22); chapa(3, L.C, 0, -50) }
  else { const s = P.lm[L.R].x > P.lm[L.C].x ? 1 : -1; chapa(1, L.H, -44 * s, -34); chapa(2, L.R, 48 * s, -30); chapa(3, L.C, -50 * s, 18) }
}

/** Las medidas en directo, numeradas como en el cuerpo (0 = la barra). */
export function enDirecto(a: Analisis, i: number): { n: number; texto: string; valor: string }[] {
  const m = a.medidas[i], r = a.reps[repEn(a, i)], gr = (v: number) => `${Math.round(v)}°`
  const alto = Math.max(0, Math.round(a.alto[i] - a.alto[r.fondo]))
  // Con la barra en el pecho el disco tapa el codo: un brazo "estirado" ahí es un error del detector, no un dato
  const tapado = m.codo > 150 && alto < r.recorrido * .35
  const barra = { n: 0, texto: 'Barra sobre el punto bajo', valor: `${alto} cm` }
  return a.tipo === 'banca'
    ? [{ n: 1, texto: 'Codo', valor: tapado ? 'tapado' : gr(m.codo) }, { n: 2, texto: 'Antebrazo inclinado', valor: gr(m.antebrazo) }, { n: 3, texto: 'Cadera despegada', valor: `${Math.round(m.despega)} cm` }, barra]
    : [{ n: 1, texto: 'Inclinación del torso', valor: gr(m.torso) }, { n: 2, texto: 'Rodilla', valor: gr(m.rodilla) }, { n: 3, texto: 'Cadera', valor: gr(m.cadera) }, barra]
}

/** El consejo de una repetición: lo peor que tenga o, si va bien, algo que hizo bien. */
export function consejoDe(a: Analisis, k: number): { texto: string; estado: Comprobacion['estado'] } {
  const r = a.reps[k], p = peorAviso(r)
  if (p) return { texto: p.consejo!, estado: p.estado }
  const bien = r.checks.filter(c => c.estado === 'ok')
  return { texto: bien[k % bien.length]?.bien ?? 'Bien hecha', estado: 'ok' }
}

export const MARCADOR = { ancho: 1080, alto: 1350, video: 660 }

/** Recorte horizontal que deja a la persona y la barra centradas en la parte del vídeo del marcador. */
export function encuadre(a: Analisis, W: number, H: number): { e: number; ox: number } {
  const e = Math.max(MARCADOR.alto / H, MARCADOR.video / W), xs = [...a.barra.pts.map(p => p.x), ...a.poses.map(p => p.lm[a.lado.C].x * W), ...a.poses.map(p => p.lm[a.lado.H].x * W)]
  const centro = (Math.min(...xs) + Math.max(...xs)) / 2 * e
  return { e, ox: Math.max(0, Math.min(W * e - MARCADOR.video, centro - MARCADOR.video / 2)) }
}

/** El marcador completo: vídeo a la izquierda y panel a la derecha. `peq` es un lienzo diminuto para el desenfoque. */
export function pintarMarcador(x: Ctx, a: Analisis, v: CanvasImageSource, i: number, W: number, H: number, cuadro: { e: number; ox: number }, peq: HTMLCanvasElement) {
  const { ancho: AN, alto: AL, video: VW } = MARCADOR, PX = VW + 22, PW = AN - VW - 44, { tipo, reps, t, alto: y, velocidad: vel } = a
  const T = (s: string, X: number, Y: number, z: number, c = '#fff', w = 500, al: CanvasTextAlign = 'left') => { x.textAlign = al; x.fillStyle = c; x.font = `${w} ${z}px ${FUENTE}`; x.fillText(s, X, Y) }
  const caja = (X: number, Y: number, w: number, h: number, r: number, c: string) => { x.beginPath(); x.roundRect(X, Y, w, h, r); x.fillStyle = c; x.fill() }
  x.save(); x.beginPath(); x.rect(0, 0, VW, AL); x.clip(); pintarVideo(x, a, v, i, W, H, cuadro.e, cuadro.ox); x.restore()

  // Cristal: el vídeo reducido a unos pocos píxeles y ampliado es un desenfoque que también funciona en Safari
  peq.getContext('2d')!.drawImage(v, 0, 0, peq.width, peq.height)
  x.save(); x.beginPath(); x.rect(VW, 0, AN - VW, AL); x.clip(); x.imageSmoothingQuality = 'high'; x.drawImage(peq, VW - 60, -60, AN - VW + 120, AL + 120); x.restore()
  x.fillStyle = 'rgba(22,26,24,.8)'; x.fillRect(VW, 0, AN - VW, AL); x.fillStyle = suave(.22); x.fillRect(VW, 0, 2, AL)

  const k = repEn(a, i), r = reps[k], empezada = i >= r.ini, cerrada = i >= r.cierre
  const viva = empezada ? notaHasta(r, i) : null, nota = viva ?? (k ? reps[k - 1].nota : null)
  T(NOMBRE_LEVANTAMIENTO[tipo], PX, 58, 34, '#fff', 700); T('/100', PX + PW, 60, 20, COLOR.vivo, 700, 'right'); T(nota === null ? '–' : String(nota), PX + PW - 48, 60, 50, '#fff', 700, 'right')
  T(`Repetición ${k + 1} de ${reps.length}`, PX, 92, 20, suave(.7)); if (nota !== null) T(`nota rep ${viva !== null ? k + 1 : k}`, PX + PW, 92, 17, suave(.6), 500, 'right')

  const fw = (PW - 12) / 4
  FASES[tipo].forEach((f, j) => { const on = a.fase[i] === f, X = PX + j * (fw + 4); caja(X, 110, fw, 36, 8, on ? COLOR.vivo : suave(.1)); T(f, X + fw / 2, 135, 19, on ? '#1d1509' : suave(.65), on ? 700 : 500, 'center') })
  const rw = Math.min(118, (PW - (reps.length - 1) * 6) / reps.length)
  reps.forEach((z, j) => {
    const X = PX + j * (rw + 6), n = i >= z.ini ? notaHasta(z, i) : null, cs = z.checks.filter(c => c.estado !== 'info'), u = (rw - 12) / cs.length
    caja(X, 160, rw, 74, 8, suave(.09)); if (j === k) { x.lineWidth = 2.5; x.strokeStyle = COLOR.vivo; x.stroke() }
    T(String(j + 1), X + 8, 181, 16, suave(.6)); T(n === null ? '–' : String(n), X + rw / 2, 211, Math.min(28, rw * .42), n === null ? suave(.4) : '#fff', 700, 'center')
    cs.forEach((c, l) => { x.fillStyle = i >= c.en ? COLOR[c.estado] : COLOR.espera; x.fillRect(X + 6 + l * u, 221, Math.max(1, u - 2), 5) })
  })

  T('Altura de la barra', PX, 268, 20, '#fff', 600); T(`${Math.round(t[i] - t[0])} de ${Math.round(t[t.length - 1] - t[0])} s`, PX + PW, 268, 17, suave(.6), 500, 'right')
  const gy = 284, gh = 92, mn = Math.min(...y), mx = Math.max(...y), gx = (j: number) => PX + j / (t.length - 1) * PW, gY = (c: number) => gy + gh - (c - mn) / (mx - mn) * gh
  const curva = (hasta: number, relleno = false) => { x.beginPath(); for (let j = 0; j <= hasta; j++) j ? x.lineTo(gx(j), gY(y[j])) : x.moveTo(gx(j), gY(y[j])); if (relleno) { x.lineTo(gx(hasta), gy + gh); x.lineTo(PX, gy + gh); x.closePath() } }
  curva(t.length - 1); x.lineWidth = 2; x.strokeStyle = suave(.22); x.stroke(); curva(i, true); x.fillStyle = 'rgba(242,178,92,.28)'; x.fill(); curva(i); x.lineWidth = 3.5; x.strokeStyle = COLOR.vivo; x.stroke()
  x.beginPath(); x.arc(gx(i), gY(y[i]), 6, 0, 7); x.fillStyle = '#fff'; x.fill()
  const vy = gy + gh + 24, vm = Math.max(...vel.map(Math.abs)) || 1
  for (let j = 0; j <= i; j += 2) { const s = vel[j] / vm * 20; x.fillStyle = s > 0 ? COLOR.ok : suave(.4); x.fillRect(gx(j), s > 0 ? vy - s : vy, 2, Math.abs(s)) }

  const f = a.fase[i], mueve = f === 'sube' || f === 'baja'
  T((mueve ? Math.abs(vel[i]) : 0).toFixed(2).replace('.', ','), PX, 494, 68, '#fff', 700); T('m/s', PX + 150, 494, 22, suave(.7)); T('velocidad de la barra', PX + PW, 462, 18, suave(.65), 500, 'right')
  T(!mueve ? 'quieta' : f === 'sube' ? '▲ sube' : '▼ baja', PX + PW, 492, 24, !mueve ? '#fff' : f === 'sube' ? COLOR.ok : COLOR.vivo, 600, 'right')
  const titulo = (s: string, Y: number) => { T(s, PX, Y, 20, '#fff', 600); x.fillStyle = COLOR.vivo; x.fillRect(PX, Y + 9, 34, 3) }
  titulo('Esta repetición', 540)
  const ya = (j: number) => i >= j, s1 = (c: number) => `${c.toFixed(1).replace('.', ',')} s`, v2 = (c: number) => `${c.toFixed(2).replace('.', ',')} m/s`
  const celdas: [string, string, boolean][] = [tipo === 'muerto' ? ['Recorrido', `${Math.round(r.recorrido)} cm`, ya(r.arriba)] : ['Bajada', s1(r.bajada), ya(r.toca)], tipo === 'muerto' ? ['Pico', v2(r.pico), ya(r.casi)] : ['Pausa abajo', s1(r.pausa), ya(r.despegue + 2)], ['Subida', s1(r.subida), ya(r.casi)], ['Media subida', v2(r.velocidad), ya(r.casi)]]
  celdas.forEach(([n, c, ok], j) => { const X = PX + (j % 2) * (PW / 2), Y = 578 + Math.floor(j / 2) * 62; T(n, X, Y, 18, suave(.62)); T(ok ? c : '…', X, Y + 31, 28, ok ? '#fff' : suave(.35), 700) })
  titulo('En directo', 716)
  enDirecto(a, i).forEach((d, j) => {
    const Y = 756 + j * 35; x.beginPath(); x.arc(PX + 12, Y - 7, d.n ? 13 : 7, 0, 7)
    if (d.n) { x.fillStyle = COLOR.ok; x.fill(); T(String(d.n), PX + 12, Y - 1, 17, COLOR.tinta, 700, 'center') } else { x.lineWidth = 3; x.strokeStyle = COLOR.barra; x.stroke() }
    T(d.texto, PX + 36, Y, 20); T(d.valor, PX + PW, Y + 1, 25, d.n ? COLOR.ok : COLOR.barra, 700, 'right')
  })
  titulo('Comprobaciones', 910)
  r.checks.forEach((c, j) => { const Y = 952 + j * 33, lista = empezada && i >= c.en; caja(PX, Y - 16, 16, 16, 4, lista ? COLOR[c.estado] : COLOR.espera); T(c.texto, PX + 26, Y, 20, lista ? '#fff' : suave(.5)); if (lista) T(c.valor, PX + PW, Y + 1, 21, COLOR[c.estado], 700, 'right') })
  if (cerrada) {
    const c = consejoDe(a, k), ls = ['']; x.font = `600 23px ${FUENTE}`
    for (const p of c.texto.split(' ')) { const u = `${ls[ls.length - 1]} ${p}`.trim(); if (x.measureText(u).width > PW - 28) ls.push(p); else ls[ls.length - 1] = u }
    const Y = 944 + r.checks.length * 33; caja(PX, Y, PW, 24 + ls.length * 29, 10, COLOR[c.estado]); ls.forEach((l, j) => T(l, PX + 14, Y + 34 + j * 29, 23, '#16201a', 600))
  }
  T('Medidas aproximadas', PX, 1332, 16, suave(.5)); T('PanelFit', PX + PW, 1332, 18, suave(.75), 600, 'right')
}
