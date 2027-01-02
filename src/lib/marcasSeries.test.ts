import { describe, it, expect } from 'vitest'
import { historialEjercicios, mejoresPorRepeticiones, mismoEjercicio, normalizarNombre, recordDeHoy, serieHecha, seriesContadas } from './marcasSeries'
import type { TrainingLogs } from '../types'

const ej = (nombre: string, extra: object = {}) => ({ nombre, porLado: false, ...extra })
const log = (fecha: string, sets: Record<number, object>, extra: object = {}) => ({ dateDone: fecha, done: true, sets, ...extra }) as any
const s = (weight: string, reps: string, extra: object = {}) => ({ weight, reps, ...extra })

describe('serieHecha / seriesContadas', () => {
  it('si la serie guarda done, manda; si no (registros antiguos), cuenta solo con el ejercicio entero hecho', () => {
    expect(serieHecha({ done: false }, { done: true })).toBe(false)
    expect(serieHecha({ done: true }, { done: false })).toBe(true)
    expect(serieHecha({}, { done: true })).toBe(true)
    expect(serieHecha({}, { done: false })).toBe(false)
  })
  it('no cuentan: sin marcar, calentamiento, sin peso o repeticiones, ni lo sacado de las estadísticas', () => {
    const l = log('2026-12-01', { 0: s('100', '5', { done: true }), 1: s('152.5', '5', { done: false }), 2: s('40', '10', { done: true, tipo: 'calentamiento' }), 3: s('', '5', { done: true }), 4: s('60', '', { done: true }) })
    expect(seriesContadas(l)).toEqual([{ peso: 100, reps: 5 }])
    expect(seriesContadas({ ...l, noContar: true })).toEqual([])
  })
  it('un registro antiguo con el ejercicio a medias no cuenta ninguna serie; entero, todas', () => {
    expect(seriesContadas(log('2026-01-01', { 0: s('100', '5') }, { done: false }))).toEqual([])
    expect(seriesContadas(log('2026-01-01', { 0: s('100', '5'), 1: s('105', '3') }))).toHaveLength(2)
  })
  it('acepta coma decimal', () => { expect(seriesContadas(log('2026-01-01', { 0: s('102,5', '5', { done: true }) }))).toEqual([{ peso: 102.5, reps: 5 }]) })
})

describe('mismoEjercicio', () => {
  it('por id cuando ambos lo tienen; si no, por nombre normalizado y nada más', () => {
    expect(mismoEjercicio(ej('Press banca', { id: 'a' }), ej('Bench press', { id: 'a' }))).toBe(true)
    expect(mismoEjercicio(ej('Press banca', { id: 'a' }), ej('Press banca', { id: 'b' }))).toBe(false)
    expect(mismoEjercicio(ej('Press  Banca '), ej('press banca'))).toBe(true)
    expect(mismoEjercicio(ej('Sentadilla'), ej('Sentadilla frontal'))).toBe(false) // sin emparejamiento aproximado
    expect(mismoEjercicio(ej('Press banca', { id: 'a' }), ej('Press banca'))).toBe(true) // uno sin id: por nombre
    expect(normalizarNombre('  Extensión  de Tríceps')).toBe('extension de triceps')
  })
  it('el peso por lado y el peso total no se comparan', () => { expect(mismoEjercicio(ej('Curl', { porLado: true }), ej('Curl'))).toBe(false) })
})

describe('historial y récord', () => {
  const plan = { weeks: [0, 1, 2].map(() => ({ days: [{ exercises: [{ name: 'Press banca' }, { name: 'Sentadilla' }, { name: '400 m', kind: 'run' }] }] })) } as any
  const logs = {
    ex_w0_d0_r0: log('2026-12-01', { 0: s('100', '5', { done: true }), 1: s('105', '3', { done: true }) }),
    ex_w1_d0_r0: log('2026-12-08', { 0: s('102.5', '5', { done: true }) }, { substituteName: 'Press banca con pausa' }),
    ex_w2_d0_r0: log('2026-12-15', { 0: s('107.5', '5', { done: true }) }), // la sesión en curso
    ex_w0_d0_r2: log('2026-12-01', { 0: s('50', '1', { done: true }) }),
  } as unknown as TrainingLogs
  const historial = historialEjercicios(logs, plan, k => k === 'ex_w2_d0_r0')

  it('deja fuera la sesión en curso y las carreras, y separa lo sustituido', () => {
    expect(historial.map(e => e.nombre).sort()).toEqual(['Press banca', 'Press banca con pausa'])
  })
  it('el récord se compara solo con las mismas repeticiones', () => {
    const mejor = mejoresPorRepeticiones(historial, ej('Press banca'))
    expect([...mejor]).toEqual([[5, 100], [3, 105]])
    expect(recordDeHoy(ej('Press banca'), [{ peso: 102.5, reps: 5 }], historial)).toEqual({ nombre: 'Press banca', best: 102.5, reps: 5, antes: 100 })
    expect(recordDeHoy(ej('Press banca'), [{ peso: 100, reps: 5 }], historial)).toBeNull() // empatar no es batir
    expect(recordDeHoy(ej('Press banca'), [{ peso: 110, reps: 4 }], historial)).toBeNull() // sin historial con 4 reps no hay con qué comparar
    expect(recordDeHoy(ej('Press banca'), [{ peso: 120, reps: 1 }], historial)).toBeNull()
  })
  it('el sustituto se compara con su propio historial, no con el del ejercicio del plan', () => {
    expect(recordDeHoy(ej('Press banca con pausa'), [{ peso: 105, reps: 5 }], historial)?.antes).toBe(102.5)
    expect(recordDeHoy(ej('Press banca con pausa'), [{ peso: 101, reps: 5 }], historial)).toBeNull() // aunque supere al Press banca normal (100)
  })
  it('la primera vez que se registra un ejercicio no es récord', () => { expect(recordDeHoy(ej('Remo con barra'), [{ peso: 60, reps: 8 }], historial)).toBeNull() })
  it('elige la serie más pesada entre varias que baten', () => {
    expect(recordDeHoy(ej('Press banca'), [{ peso: 102.5, reps: 5 }, { peso: 107.5, reps: 3 }], historial)).toEqual({ nombre: 'Press banca', best: 107.5, reps: 3, antes: 105 })
  })
  it('lo tecleado y no marcado, y los calentamientos de otra sesión, no inflan el historial', () => {
    const l2 = { ex_w0_d0_r0: log('2026-12-01', { 0: s('100', '5', { done: true }), 1: s('152.5', '5', { done: false }) }) } as unknown as TrainingLogs
    const h = historialEjercicios(l2, plan)
    expect(mejoresPorRepeticiones(h, ej('Press banca')).get(5)).toBe(100)
  })
})
