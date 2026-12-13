// Lee el vídeo en el propio navegador: saca los fotogramas en gris para seguir el disco (./disco) y pasa el detector de
// postura (MediaPipe, licencia Apache 2.0) por uno de cada dos. El vídeo no sale del dispositivo.
// Se carga bajo demanda: la librería, el .wasm (nuestro, con hash, lo cachea el service worker) y el modelo (de Google,
// se guarda en la caché del navegador la primera vez).
import { PoseLandmarker } from '@mediapipe/tasks-vision'
import wasmLoader from '@mediapipe/tasks-vision/vision_wasm_internal.js?url'
import wasmBinary from '@mediapipe/tasks-vision/vision_wasm_internal.wasm?url'
import { analizarSerie, type Analisis } from './analisis'
import { seguimientoFiable, seguirDisco } from './disco'
import type { Barra, Cuerpo, FotogramaCuerpo, TipoLevantamiento } from './tipos'

// En el ordenador, el detector preciso (30 MB); en el móvil, el mediano (9 MB, tres veces más rápido y algo más ruidoso)
const enMovil = () => globalThis.matchMedia?.('(pointer: coarse)').matches ?? false
const urlModelo = () => { const m = enMovil() ? 'full' : 'heavy'; return `https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_${m}/float16/1/pose_landmarker_${m}.task` }
const CACHE = 'panelfit-tecnica-v1'
const FPS = 20
export const MAX_SEGUNDOS = 75

async function modelo(): Promise<Uint8Array> {
  const MODELO = urlModelo()
  const cache = await globalThis.caches?.open(CACHE).catch(() => null)
  let r = await cache?.match(MODELO)
  if (!r) {
    r = await fetch(MODELO)
    if (!r.ok) throw new Error('No se ha podido descargar el detector. Comprueba la conexión y vuelve a probar.')
    await cache?.put(MODELO, r.clone()).catch(() => {})
  }
  return new Uint8Array(await r.arrayBuffer())
}

let detector: Promise<PoseLandmarker> | null = null
let reloj = 0 // MediaPipe exige marcas de tiempo siempre crecientes, también entre un vídeo y el siguiente
function cargarDetector(): Promise<PoseLandmarker> {
  detector ??= modelo().then(modelAssetBuffer => PoseLandmarker.createFromOptions(
    { wasmLoaderPath: wasmLoader, wasmBinaryPath: wasmBinary },
    { baseOptions: { modelAssetBuffer, delegate: 'CPU' }, runningMode: 'VIDEO', numPoses: 1 },
  )).catch(e => { detector = null; throw e })
  return detector
}

export function irA(v: HTMLVideoElement, t: number): Promise<void> {
  return new Promise(ok => {
    if (Math.abs(v.currentTime - t) < .001 && v.readyState >= 2) return ok()
    const fin = () => { clearTimeout(limite); v.removeEventListener('seeked', fin); ok() }
    const limite = setTimeout(fin, 4000)
    v.addEventListener('seeked', fin)
    v.currentTime = t
  })
}

type Giro = 0 | 1 | -1 // 1: la cabeza está a la derecha; −1: a la izquierda
/** Dibuja el fotograma, girado si la persona está tumbada: el detector está hecho para gente de pie. */
function dibujar(x: CanvasRenderingContext2D, v: CanvasImageSource, W: number, H: number, g: Giro) {
  if (g === 0) { x.setTransform(1, 0, 0, 1, 0, 0) } else if (g === 1) x.setTransform(0, -1, 1, 0, 0, W); else x.setTransform(0, 1, -1, 0, H, 0)
  x.drawImage(v, 0, 0, W, H)
  x.setTransform(1, 0, 0, 1, 0, 0)
}

export interface PeticionAnalisis {
  video: HTMLVideoElement
  tipo: TipoLevantamiento
  desde: number; hasta: number                  // segundos
  disco: { t: number; x: number; y: number; d: number } // dónde se tocó el disco, en píxeles del vídeo, y su diámetro
  progreso: (p: number, texto: string) => void
  cancelado: () => boolean
}

export async function analizarVideo(o: PeticionAnalisis): Promise<Analisis> {
  const { video: v, tipo, disco, progreso } = o
  const desde = Math.max(0, o.desde), hasta = Math.min(o.hasta, v.duration - .05, desde + MAX_SEGUNDOS)
  const N = Math.floor((hasta - desde) * FPS)
  if (N < FPS * 2) throw new Error('El tramo es demasiado corto: marca toda la serie.')
  progreso(0, 'Preparando el detector')
  const pl = await cargarDetector()

  const AV = v.videoWidth, HV = v.videoHeight
  const e = Math.max(AV, HV) / 320, W = Math.round(AV / e), H = Math.round(HV / e)
  const peq = document.createElement('canvas'); peq.width = W; peq.height = H
  const gp = peq.getContext('2d', { willReadFrequently: true })!
  // El detector reduce la imagen por su cuenta: con 960 px de lado largo le sobra
  const r = Math.min(1, 960 / Math.max(AV, HV)), PW = Math.round(AV * r), PH = Math.round(HV * r)
  const lienzo = document.createElement('canvas'), gl = lienzo.getContext('2d', { willReadFrequently: true })!
  const detectar = (g: Giro): FotogramaCuerpo | null => {
    lienzo.width = g ? PH : PW; lienzo.height = g ? PW : PH
    dibujar(gl, v, PW, PH, g)
    reloj += 50
    const d = pl.detectForVideo(lienzo, reloj), lm = d.landmarks[0], w = d.worldLandmarks[0]
    if (!lm || !w) return null
    const vis = (q: { visibility?: number }) => q.visibility ?? 0
    return {
      t: 0,
      lm: lm.map(q => g === 0 ? { x: q.x, y: q.y, z: q.z, visibility: vis(q) } : g === 1 ? { x: 1 - q.y, y: q.x, z: q.z, visibility: vis(q) } : { x: q.y, y: 1 - q.x, z: q.z, visibility: vis(q) }),
      w: w.map(q => g === 0 ? { x: q.x, y: q.y, z: q.z, visibility: vis(q) } : g === 1 ? { x: -q.y, y: q.x, z: q.z, visibility: vis(q) } : { x: q.y, y: -q.x, z: q.z, visibility: vis(q) }),
    }
  }

  // En banca, ¿hacia qué lado está la cabeza? Se prueba en los dos sentidos y gana el que mejor ve el cuerpo
  let giro: Giro = 0
  if (tipo === 'banca') {
    const valor = { 1: 0, '-1': 0 } as Record<string, number>
    for (const t of [disco.t, desde + (hasta - desde) * .4, desde + (hasta - desde) * .6]) {
      await irA(v, t)
      for (const g of [1, -1] as const) {
        const d = detectar(g) && detectar(g) // la segunda vez ya está centrado en la persona
        if (!d) continue
        const pie = d.w[0].y, ks = [11, 12, 23, 24, 25, 26]
        // De verdad tumbado: en la imagen girada la cabeza queda por encima de la cadera
        const cabezaArriba = g === 1 ? d.lm[0].x > d.lm[23].x : d.lm[0].x < d.lm[23].x
        if (Number.isFinite(pie)) valor[g] += (cabezaArriba ? 1 : .2) * ks.reduce((s, k) => s + d.lm[k].visibility, 0)
      }
    }
    giro = valor[1] >= valor['-1'] ? 1 : -1
  }

  const gris: Uint8Array[] = [], tiempos: number[] = [], cuerpo: FotogramaCuerpo[] = []
  for (let i = 0; i <= N; i++) {
    if (o.cancelado()) throw new Error('cancelado')
    const t = desde + i / FPS
    await irA(v, t)
    gp.drawImage(v, 0, 0, W, H)
    const p = gp.getImageData(0, 0, W, H).data, q = new Uint8Array(W * H)
    for (let k = 0, j = 0; k < q.length; k++, j += 4) q[k] = (77 * p[j] + 151 * p[j + 1] + 28 * p[j + 2]) >> 8
    gris.push(q); tiempos.push(t)
    if (i % 2 === 0) { const d = detectar(giro); if (d) cuerpo.push({ ...d, t }) }
    if (i % 4 === 0) { progreso(.05 + .8 * i / N, 'Mirando el vídeo'); await new Promise(r2 => setTimeout(r2)) }
  }

  progreso(.87, 'Siguiendo la barra')
  await new Promise(r2 => setTimeout(r2, 20))
  const i0 = Math.max(0, Math.min(N, Math.round((disco.t - desde) * FPS)))
  const pts = seguirDisco(gris, W, H, i0, { x: disco.x / e, y: disco.y / e }, disco.d / e / 2)
  if (!seguimientoFiable(pts, tipo === 'muerto' ? { alto: H, radio: disco.d / e / 2 } : undefined)) throw new Error('He perdido el disco a mitad del vídeo. Toca justo en el centro del disco y ajusta el círculo a su borde.')
  const barra: Barra = { fps: FPS, d: disco.d, pts: pts.map((p2, i) => ({ t: tiempos[i], x: p2.x * e, y: p2.y * e, s: p2.s })) }
  const c: Cuerpo = { ancho: AV, alto: HV, frames: cuerpo }
  progreso(.97, 'Calculando')
  return recortar(analizarSerie(tipo, c, barra), c)
}

/** Quita lo que sobra antes de la primera repetición y después de la última (colocarse, dejar la barra…). */
function recortar(a: Analisis, c: Cuerpo): Analisis {
  const i0 = Math.max(0, a.reps[0].ini - FPS), i1 = Math.min(a.t.length - 1, a.reps[a.reps.length - 1].arriba + Math.round(FPS * 1.2))
  if (i0 < FPS && i1 > a.t.length - FPS) return a
  return analizarSerie(a.tipo, c, { ...a.barra, pts: a.barra.pts.slice(i0, i1 + 1) })
}
