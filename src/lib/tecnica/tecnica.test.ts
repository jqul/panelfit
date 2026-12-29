import { describe, it, expect } from 'vitest'
import { seguirDisco, seguimientoFiable } from './disco'
import { analizarSerie, aGuardar, notaHasta, peorAviso, type Analisis } from './analisis'
import { enDirecto } from './pintar'
import { avisoPrincipal, levantamientoDe, resumenAnalisis, tecnicaParaCliente, type Barra, type Cuerpo, type PuntoCuerpo } from './tipos'

describe('levantamientoDe', () => {
  it('reconoce los tres básicos con sus variantes de barra', () => {
    expect(levantamientoDe('Press banca pesado')).toBe('banca')
    expect(levantamientoDe('Banca parada 3"')).toBe('banca')
    expect(levantamientoDe('Sentadilla pesada — AMRAP')).toBe('sentadilla')
    expect(levantamientoDe('Peso muerto deficit')).toBe('muerto')
  })
  it('descarta lo que no sabe medir', () => {
    for (const n of ['Press inclinado con mancuernas', 'Peso muerto rumano', 'Sentadilla búlgara', 'Sentadilla goblet', 'Press banca en multipower', 'Remo máquina', 'Banco scott'])
      expect(levantamientoDe(n)).toBeNull()
  })
})

// Un disco con dibujo (para que no valga cualquier mancha oscura) sobre un fondo con textura
function fotograma(W: number, H: number, cx: number, cy: number, R: number): Uint8Array {
  const q = new Uint8Array(W * H)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const d = Math.hypot(x - cx, y - cy)
    q[y * W + x] = d > R ? 150 + ((x * 7 + y * 13) % 40) : d < R * .2 ? 180 : d > R * .6 && d < R * .7 ? 90 : 30 + ((x - cx > 0) !== (y - cy > 0) ? 15 : 0)
  }
  return q
}

describe('seguirDisco', () => {
  it('sigue el disco hacia delante y hacia atrás desde donde se toca', () => {
    const ys = Array.from({ length: 40 }, (_, i) => 60 + 30 * Math.sin(i / 6))
    const pts = seguirDisco(ys.map(y => fotograma(120, 140, 60, y, 16)), 120, 140, 12, { x: 60, y: ys[12] }, 16)
    pts.forEach((p, i) => { expect(Math.abs(p.y - ys[i])).toBeLessThan(1.5); expect(Math.abs(p.x - 60)).toBeLessThan(1.5) })
    expect(seguimientoFiable(pts)).toBe(true)
  })
  it('avisa si se pierde', () => {
    expect(seguimientoFiable(Array.from({ length: 10 }, (_, i) => ({ s: i < 5 ? .9 : .1 })))).toBe(false)
  })
})

// ── Serie inventada: el disco mide 225 px (45 cm → 5 px/cm) y la barra baja 50 cm ──
const FPS = 20, PX = 5
function serie(reps: { baja: number; para: number; sube: number; cm: number }[]): { barra: Barra; t: number[] } {
  const ys: number[] = [], pon = (n: number, f: (k: number) => number) => { for (let i = 0; i < n; i++) ys.push(f((i + 1) / n)) }
  pon(FPS, () => 0)
  for (const r of reps) {
    const s = (k: number) => (1 - Math.cos(Math.PI * k)) / 2
    pon(r.baja * FPS, k => r.cm * s(k)); pon(r.para * FPS, () => r.cm); pon(r.sube * FPS, k => r.cm * (1 - s(k))); pon(FPS, () => 0)
  }
  return { barra: { fps: FPS, d: 45 * PX, pts: ys.map((c, i) => ({ t: i / FPS, x: 300, y: 300 + c * PX, s: 1 })) }, t: ys.map((_, i) => i / FPS) }
}
// Persona tumbada (banca): cadera, hombro, codo y mano en vertical sobre el hombro; `sube` despega la cadera unos cm
function tumbado(t: number[], despega: (t: number) => number): Cuerpo {
  return {
    ancho: 720, alto: 1280, frames: t.filter((_, i) => i % 2 === 0).map(s => {
      const lm: PuntoCuerpo[] = Array.from({ length: 33 }, () => ({ x: .5, y: .5, z: 0, visibility: .9 }))
      const pon = (ks: number[], x: number, y: number) => ks.forEach(k => { lm[k] = { x: x / 720, y: y / 1280, z: 0, visibility: .9 } })
      pon([11, 12], 480, 620); pon([13, 14], 480, 500); pon([15, 16], 480, 380)
      pon([23, 24], 220, 610 - despega(s) * PX); pon([25, 26], 40, 680); pon([27, 28], 160, 800)
      return { t: s, lm, w: lm.map(q => ({ ...q })) }
    }),
  }
}

describe('analizarSerie (banca)', () => {
  const s = serie([{ baja: 1.5, para: 2, sube: 1, cm: 40 }, { baja: 1.5, para: 0, sube: 1, cm: 40 }])
  const a = analizarSerie('banca', tumbado(s.t, t => (t > 8.4 && t < 9.4 ? 5 : 0)), s.barra)
  it('cuenta las repeticiones y mide recorrido, pausa y velocidad', () => {
    expect(a.reps).toHaveLength(2)
    expect(a.reps[0].recorrido).toBeCloseTo(40, 0)
    expect(a.reps[0].pausa).toBeGreaterThan(1.8); expect(a.reps[0].pausa).toBeLessThan(2.7)
    expect(a.reps[0].velocidad).toBeGreaterThan(.35); expect(a.reps[0].velocidad).toBeLessThan(.6)
  })
  it('la buena saca 100; sin pausa y con la cadera despegada, avisa y baja la nota', () => {
    expect(a.reps[0].nota).toBe(100); expect(peorAviso(a.reps[0])).toBeNull()
    const c = (txt: string) => a.reps[1].checks.find(q => q.texto === txt)!
    expect(c('Cadera en el banco').estado).toBe('aviso')
    expect(a.reps[1].nota).toBeLessThan(100)
  })
  it('lo que no sabe juzgar no cuenta en la nota', () => {
    expect(a.reps[0].checks.find(q => q.estado === 'info')?.valor).toBe('míralo tú')
  })
  it('las comprobaciones se cierran durante la repetición', () => {
    expect(notaHasta(a.reps[0], a.reps[0].ini)).toBeNull()
    expect(notaHasta(a.reps[0], a.reps[0].toca)).toBe(100)
  })
  it('se guarda solo con números y se resume', () => {
    const g = aGuardar(a, '2026-12-14')
    expect(g.reps[0]).toMatchObject({ n: 1, nota: 100, recorrido: 40 })
    expect(resumenAnalisis(g)).toMatch(/^2 reps · nota \d+ · 0,\d\d m\/s$/)
    expect(avisoPrincipal(g)).not.toBeNull()
  })
})

describe('errores con texto para el usuario', () => {
  it('la barra no se mueve o no se ve a nadie', () => {
    const s = serie([{ baja: 1, para: 0, sube: 1, cm: 4 }])
    expect(() => analizarSerie('banca', tumbado(s.t, () => 0), s.barra)).toThrow(/casi no se mueve/)
    expect(() => analizarSerie('banca', { ancho: 1, alto: 1, frames: [] }, s.barra)).toThrow(/No se ve bien/)
  })
})

describe('enDirecto', () => {
  const de = (codo: number, alto: number) => enDirecto({ tipo: 'banca', medidas: [{ codo, antebrazo: 5, despega: 0 }], alto: [alto, 0], reps: [{ ini: 0, fondo: 1, recorrido: 40 }] } as unknown as Analisis, 0)[0].valor
  it('con la barra en el pecho no da un codo «estirado»: lo tapa el disco', () => {
    expect(de(176, 2)).toBe('tapado')
    expect(de(80, 2)).toBe('80°')
    expect(de(176, 40)).toBe('176°')
  })
})

describe('tecnicaParaCliente', () => {
  it('solo si el entrenador lo activó y el ejercicio es uno de los tres que se saben medir', () => {
    expect(tecnicaParaCliente({ tecnicaCliente: true }, 'Press banca')).toBe(true)
    expect(tecnicaParaCliente({ tecnicaCliente: true }, 'Sentadilla trasera')).toBe(true)
    expect(tecnicaParaCliente({ tecnicaCliente: true }, 'Press inclinado con mancuernas')).toBe(false)
    expect(tecnicaParaCliente({ tecnicaCliente: true }, 'Curl de bíceps')).toBe(false)
    expect(tecnicaParaCliente({ tecnicaCliente: false }, 'Press banca')).toBe(false)
    expect(tecnicaParaCliente({}, 'Press banca')).toBe(false)
    expect(tecnicaParaCliente(null, 'Press banca')).toBe(false)
  })
})
