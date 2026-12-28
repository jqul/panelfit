import { describe, it, expect } from 'vitest'
import { leerVelocidad, levantamientoVbt, perfilVbt, puntosCargaVelocidad, velocidadValida, MVT_POR_LEVANTAMIENTO } from './vbt'
import type { TrainingLogs } from '../types'

describe('leerVelocidad', () => {
  it('acepta coma y punto por igual', () => {
    expect(leerVelocidad('0,45')).toEqual({ ok: true, valor: 0.45 })
    expect(leerVelocidad('0.45')).toEqual({ ok: true, valor: 0.45 })
    expect(leerVelocidad(' .6 ')).toEqual({ ok: true, valor: 0.6 })
    expect(leerVelocidad('1,')).toEqual({ ok: true, valor: 1 })
  })
  it('redondea a dos decimales', () => {
    expect(leerVelocidad('0,456')).toEqual({ ok: true, valor: 0.46 })
  })
  it('vacío es quitar la velocidad, no un error', () => {
    expect(leerVelocidad('')).toEqual({ ok: true, valor: undefined })
    expect(leerVelocidad('   ')).toEqual({ ok: true, valor: undefined })
  })
  it('rechaza cero, negativos, texto, notación científica y valores no finitos', () => {
    for (const t of ['0', '0,00', '-0,4', 'abc', '0,4,5', '1e2', 'Infinity', 'NaN', '0,4 m/s', '--']) expect(leerVelocidad(t).ok, t).toBe(false)
  })
  it('rechaza lo que está fuera de un rango razonable, con un mensaje que dice por qué', () => {
    const alto = leerVelocidad('45'), bajo = leerVelocidad('0,01')
    expect(alto.ok).toBe(false); expect(bajo.ok).toBe(false)
    if (!alto.ok) expect(alto.error).toMatch(/fuera de lo normal/)
    expect(leerVelocidad('2,5').ok).toBe(true)
    expect(leerVelocidad('2,51').ok).toBe(false)
    expect(leerVelocidad('0,05').ok).toBe(true)
  })
  it('velocidadValida filtra datos viejos sin validar', () => {
    expect(velocidadValida(0.5)).toBe(true)
    for (const v of [0, -1, NaN, Infinity, 99, undefined, '0.5']) expect(velocidadValida(v)).toBe(false)
  })
})

describe('levantamientoVbt', () => {
  it('la versión base de sentadilla y banca con barra tiene parámetro', () => {
    for (const n of ['Sentadilla', 'Sentadilla con barra', 'Sentadilla con barra (back squat)', 'Sentadilla trasera', 'Back squat', '  sentadilla  CON BARRA ']) expect(levantamientoVbt(n), n).toBe('sentadilla')
    for (const n of ['Press banca', 'Press de banca', 'Press banca plano', 'Press de banca con barra', 'Bench press', 'press banca']) expect(levantamientoVbt(n), n).toBe('banca')
  })

  it('las variantes NO estiman, aunque el análisis por vídeo las reconozca (sus umbrales no están validados)', () => {
    const variantes = [
      'Sentadilla frontal', 'Sentadilla frontal (front squat)', 'Sentadilla con pausa', 'Sentadilla zercher con barra', 'Sentadilla sobre la cabeza con barra',
      'Sentadilla en caja', 'Sentadilla banco con barra', 'Sentadilla sumo', 'Sentadilla con lastrado', 'Sentadilla velocidad con barra',
      'Sentadilla bajo barra con barra', 'Sentadilla completo con barra', 'Sentadilla trasera con pausa', 'Sentadilla / Banca / Militar',
      'Press banca con agarre cerrado', 'Press banca cerrado', 'Press de banca con pausa', 'Press banca pesado', 'Press banca con mancuernas',
      'Press banca inclinado', 'Press banca declinado', 'Press banca con tempo', 'Press banca con banda', 'Press banca con cadenas',
    ]
    for (const n of variantes) expect(levantamientoVbt(n), n).toBeNull()
  })

  it('cada parámetro tiene un valor razonable', () => {
    for (const v of Object.values(MVT_POR_LEVANTAMIENTO)) { expect(v).toBeGreaterThan(0.1); expect(v).toBeLessThan(0.5) }
  })

  it('el resto de ejercicios no estima', () => {
    for (const n of ['Peso muerto', 'Curl de bíceps', 'Press inclinado', 'Sentadilla búlgara', 'Remo con barra', 'Hip thrust', 'Prensa', '']) expect(levantamientoVbt(n), n).toBeNull()
  })
})

// Recta exacta de banca: peso = 140 − 100·v → a 0,2 m/s da 120 kg
const limpio = [{ weight: 60, velocity: 0.8 }, { weight: 80, velocity: 0.6 }, { weight: 100, velocity: 0.4 }]

describe('perfilVbt', () => {
  it('con datos limpios estima, y dice cuántas cargas y qué ajuste', () => {
    const p = perfilVbt('Press banca', limpio)
    expect(p.oneRM).toBe(120)
    expect(p.cargas).toBe(3)
    expect(p.r2).toBe(1)
    expect(p.motivo).toBeNull()
  })
  it('con datos escasos no estima: dos cargas no bastan', () => {
    const p = perfilVbt('Press banca', limpio.slice(0, 2))
    expect(p.oneRM).toBeNull(); expect(p.motivo).toBe('pocas_cargas'); expect(p.cargas).toBe(2)
    expect(perfilVbt('Press banca', []).motivo).toBe('pocas_cargas')
  })
  it('varias series a la misma carga cuentan una vez (duplicados)', () => {
    const p = perfilVbt('Press banca', [...limpio, { weight: 100, velocity: 0.4 }, { weight: 100, velocity: 0.4 }, { weight: 60, velocity: 0.8 }])
    expect(p.cargas).toBe(3); expect(p.oneRM).toBe(120)
  })
  it('con datos inválidos (cero, negativos, fuera de rango) los ignora y no estima de más', () => {
    const p = perfilVbt('Press banca', [...limpio.slice(0, 2), { weight: 100, velocity: 0 }, { weight: 110, velocity: -0.4 }, { weight: 120, velocity: 45 }, { weight: 0, velocity: 0.5 }])
    expect(p.oneRM).toBeNull(); expect(p.cargas).toBe(2)
  })
  it('no estima si las cargas están muy juntas', () => {
    const p = perfilVbt('Press banca', [{ weight: 98, velocity: 0.42 }, { weight: 100, velocity: 0.4 }, { weight: 102, velocity: 0.38 }])
    expect(p.oneRM).toBeNull(); expect(p.motivo).toBe('cargas_juntas')
  })
  it('no estima si las velocidades no siguen una línea con la carga (ruido)', () => {
    const p = perfilVbt('Press banca', [{ weight: 60, velocity: 0.9 }, { weight: 80, velocity: 0.5 }, { weight: 100, velocity: 0.8 }, { weight: 120, velocity: 0.4 }])
    expect(p.oneRM).toBeNull(); expect(p.motivo).toBe('ajuste_malo')
  })
  it('no estima si con más peso no va más lento (datos incoherentes)', () => {
    const p = perfilVbt('Press banca', [{ weight: 60, velocity: 0.4 }, { weight: 80, velocity: 0.6 }, { weight: 100, velocity: 0.8 }])
    expect(p.oneRM).toBeNull(); expect(p.motivo).toBe('pendiente')
  })
  it('no estima si habría que extrapolar demasiado por encima de la carga más pesada', () => {
    const p = perfilVbt('Press banca', [{ weight: 40, velocity: 1.0 }, { weight: 50, velocity: 0.9 }, { weight: 60, velocity: 0.8 }]) // recta suave: 1RM ≫ 60
    expect(p.oneRM).toBeNull(); expect(p.motivo).toBe('extrapola_mucho')
  })
  it('ejercicio no soportado: no estima aunque los datos sean perfectos', () => {
    for (const n of ['Peso muerto', 'Curl de bíceps', 'Prensa', 'Press banca con mancuernas']) {
      const p = perfilVbt(n, limpio)
      expect(p.oneRM, n).toBeNull(); expect(p.motivo).toBe('sin_parametro')
    }
  })
  it('la sentadilla usa su propio umbral (más alto) y por eso da menos 1RM que la banca con los mismos datos', () => {
    expect(perfilVbt('Sentadilla', limpio).oneRM).toBe(110) // 140 − 100·0,3
  })
})

describe('puntosCargaVelocidad', () => {
  const ej = (name: string) => ({ name, sets: '3x5', weight: '', isMain: true, comment: '' })
  const plan = { weeks: [{ label: 'S1', rpe: '', isCurrent: true, days: [{ title: 'A', focus: '', exercises: [ej('Press banca'), ej('Sentadilla')] }] }] } as unknown as Parameters<typeof puntosCargaVelocidad>[0]
  const serie = (weight: string, velocity?: number, tipo?: 'calentamiento' | 'dropset' | 'fallo') => ({ weight, reps: '5', velocity, ...(tipo ? { tipo } : {}) })
  const logs = (o: Record<string, unknown>): TrainingLogs => o as unknown as TrainingLogs

  it('cuenta las series normales con velocidad válida', () => {
    const l = logs({ ex_w0_d0_r0: { done: true, dateDone: '2026-12-01', sets: { 0: serie('60', 0.8), 1: serie('80,5', 0.6), 2: serie('100') } } })
    expect(puntosCargaVelocidad(plan, l, 'Press banca')).toEqual([{ weight: 60, velocity: 0.8 }, { weight: 80.5, velocity: 0.6 }])
  })
  it('deja fuera calentamientos, dropsets y series al fallo', () => {
    const l = logs({ ex_w0_d0_r0: { done: true, dateDone: '2026-12-01', sets: { 0: serie('40', 1.1, 'calentamiento'), 1: serie('80', 0.6), 2: serie('60', 0.5, 'dropset'), 3: serie('85', 0.2, 'fallo') } } })
    expect(puntosCargaVelocidad(plan, l, 'Press banca')).toEqual([{ weight: 80, velocity: 0.6 }])
  })
  it('deja fuera velocidades inválidas guardadas antes (cero, negativas, absurdas)', () => {
    const l = logs({ ex_w0_d0_r0: { done: true, dateDone: '2026-12-01', sets: { 0: serie('60', 0), 1: serie('70', -1), 2: serie('80', 45), 3: serie('90', 0.5) } } })
    expect(puntosCargaVelocidad(plan, l, 'Press banca')).toEqual([{ weight: 90, velocity: 0.5 }])
  })
  it('una sustitución cuenta para lo que se hizo, no para lo que decía el plan', () => {
    const l = logs({
      ex_w0_d0_r0: { done: true, dateDone: '2026-12-01', substituteName: 'Press con mancuernas', sets: { 0: serie('30', 0.7) } },
      ex_w0_d0_r1: { done: true, dateDone: '2026-12-01', substituteName: 'Press banca', sets: { 0: serie('90', 0.5) } },
    })
    expect(puntosCargaVelocidad(plan, l, 'Press banca')).toEqual([{ weight: 90, velocity: 0.5 }])
  })
  it('sin fecha de realización no cuenta, y se puede pedir solo hoy o solo lo anterior', () => {
    const l = logs({
      ex_w0_d0_r0: { done: false, sets: { 0: serie('60', 0.8) } },
      ex_w0_d0_r1: { done: true, dateDone: '2026-12-01', sets: { 0: serie('70', 0.6) } },
    })
    expect(puntosCargaVelocidad(plan, l, 'Press banca')).toEqual([])
    expect(puntosCargaVelocidad(plan, l, 'Sentadilla', { solo: '2026-12-01' })).toHaveLength(1)
    expect(puntosCargaVelocidad(plan, l, 'Sentadilla', { excluir: '2026-12-01' })).toHaveLength(0)
  })
})
