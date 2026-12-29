import { describe, it, expect } from 'vitest'
import { restaurarFila, restaurarLog, sigueVigente, type PuntoDeshacer } from './deshacerSerie'

type Fila = Record<number, { weight: string; reps: string; done: boolean; velocity?: number }>
type Entrada = { sets: Record<number, { weight: string; reps: string; velocity?: number }>; done: boolean; dateDone?: string }

const filaAntes: Fila = { 0: { weight: '100', reps: '5', done: false, velocity: 0.45 }, 1: { weight: '', reps: '5', done: false } }
const filaDespues: Fila = { 0: { weight: '100', reps: '5', done: true, velocity: 0.45 }, 1: { weight: '85', reps: '5', done: false } }
const logAntes: Entrada = { sets: {}, done: false }
const logDespues: Entrada = { sets: { 0: { weight: '100', reps: '5', velocity: 0.45 } }, done: false, dateDone: '2026-12-28' }

const punto = (extra: Partial<PuntoDeshacer<Fila, Entrada>> = {}): PuntoDeshacer<Fila, Entrada> => ({
  id: 1, ri: 0, si: 0, filaAntes, filaDespues, logAntes, logDespues, backoffAntes: undefined, ...extra,
})

describe('sigueVigente', () => {
  it('vale mientras la fila es la misma y el registro tiene el mismo contenido', () => {
    expect(sigueVigente(punto(), filaDespues, structuredClone(logDespues))).toBe(true)
  })
  it('no vale si la fila cambió (otro peso, otro RIR, otra velocidad: es otro objeto)', () => {
    expect(sigueVigente(punto(), { ...filaDespues, 1: { ...filaDespues[1], weight: '90' } }, logDespues)).toBe(false)
  })
  it('no vale si el registro cambió por otro lado (por ejemplo, se contestó una pregunta de ese ejercicio)', () => {
    expect(sigueVigente(punto(), filaDespues, { ...logDespues, done: true })).toBe(false)
  })
  it('no vale si la fila o el registro desaparecieron', () => {
    expect(sigueVigente(punto(), undefined, logDespues)).toBe(false)
    expect(sigueVigente(punto(), filaDespues, undefined)).toBe(false)
  })
})

describe('restaurarFila', () => {
  it('devuelve la fila a como estaba, con la velocidad y las bajadas sin precargar, y no toca otros ejercicios', () => {
    const otro: Fila = { 0: { weight: '60', reps: '10', done: true } }
    const r = restaurarFila({ 0: filaDespues, 1: otro }, punto())
    expect(r[0]).toBe(filaAntes)
    expect(r[1]).toBe(otro)
  })
  it('si la fila no existía antes, la quita', () => {
    expect(restaurarFila({ 0: filaDespues }, punto({ filaAntes: undefined }))).toEqual({})
  })
  it('no modifica el objeto que recibe', () => {
    const entrada = { 0: filaDespues }
    restaurarFila(entrada, punto())
    expect(entrada[0]).toBe(filaDespues)
  })
})

describe('restaurarLog', () => {
  it('devuelve la entrada del ejercicio a como estaba y deja las demás', () => {
    const otra: Entrada = { sets: {}, done: true }
    const r = restaurarLog({ ex_a_r0: logDespues, ex_a_r1: otra }, 'ex_a_r0', punto(), { sets: {}, done: false })
    expect(r.ex_a_r0).toBe(logAntes)
    expect(r.ex_a_r1).toBe(otra)
  })
  it('si no había entrada antes, escribe una vacía y NO borra la clave (un borrado no se sincroniza y la serie volvería al recargar)', () => {
    const vacio: Entrada = { sets: {}, done: false }
    const r = restaurarLog({ ex_a_r0: logDespues }, 'ex_a_r0', punto({ logAntes: undefined }), vacio)
    expect(r.ex_a_r0).toBe(vacio)
    expect(r.ex_a_r0.dateDone).toBeUndefined() // sin fecha ni series: no cuenta como entreno hecho
  })
})
