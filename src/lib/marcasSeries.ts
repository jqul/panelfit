// Qué series cuentan para un récord y cómo se compara: UNA sola definición para el aviso en vivo, el cierre del entreno,
// el aviso al entrenador y la tabla de mejores marcas de Progreso, para que no se contradigan.
//
// Reglas:
//  · Cuenta una serie HECHA (marcada), con peso y repeticiones, que no sea de calentamiento y de un registro que no se
//    haya sacado de las estadísticas («No contar en el progreso»). Las carreras y las sesiones libres no tienen kg×reps.
//  · «Hecha»: si la serie guarda `done`, manda ese valor. Los registros antiguos no lo guardaban: en ellos sus series
//    cuentan solo si el ejercicio entero figura como hecho (así un peso tecleado o precargado y nunca marcado no cuenta).
//  · Récord = mayor carga registrada PARA ESAS MISMAS REPETICIONES en el mismo ejercicio realmente hecho. Sin 1RM
//    estimado. Si el ejercicio no tiene historial con esas repeticiones, no hay con qué compararlo y no es récord (la
//    primera vez que se registra algo no es batir nada).
//  · Mismo ejercicio = mismo id estable si ambos lo tienen; si no, el mismo nombre normalizado (minúsculas, sin acentos,
//    espacios colapsados) y nada más: sin emparejamiento aproximado. Además, mismo modo de apuntar el peso (por lado o no).
//  · El ejercicio realmente hecho es el sustituto si lo hubo (`substituteName`), no el del hueco del plan.

import type { ExerciseLog, LogSet, TrainingLogs, TrainingPlan } from '../types'
import { esCalentamiento, type TipoSerie } from './tipoSerie'
import { cuentaEnProgreso } from './cuentaEnProgreso'

export interface EjercicioRealizado { nombre: string; id?: string; porLado: boolean }
export interface SerieContada { peso: number; reps: number }
export interface EntradaHistorial extends EjercicioRealizado { fecha: string; series: SerieContada[] }
export interface RecordSerie { nombre: string; best: number; reps: number; antes: number }

const num = (v?: string) => parseFloat(String(v ?? '').replace(',', '.')) || 0
const ent = (v?: string) => parseInt(String(v ?? ''), 10) || 0

/** Nombre sin diferencias de mayúsculas, acentos ni espacios; nada más (no se aproxima). */
export const normalizarNombre = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()

export function mismoEjercicio(a: EjercicioRealizado, b: EjercicioRealizado): boolean {
  if (a.porLado !== b.porLado) return false
  if (a.id && b.id) return a.id === b.id
  const na = normalizarNombre(a.nombre)
  return !!na && na === normalizarNombre(b.nombre)
}

/** ¿Cuenta esta serie como hecha? Ver el criterio arriba para los registros antiguos sin `done`. */
export const serieHecha = (s: Pick<LogSet, 'done'>, log: Pick<ExerciseLog, 'done'>): boolean => (s.done !== undefined ? s.done : log.done === true)

/** El ejercicio realmente hecho, según su registro (el sustituto si lo hubo) y cómo se apunta su peso. */
export const ejercicioRealizado = (ex: { name: string; pesoPorLado?: boolean }, log?: Pick<ExerciseLog, 'substituteName' | 'sustitucion'> | null): EjercicioRealizado =>
  ({ nombre: (log?.substituteName || ex.name || '').trim(), id: log?.sustitucion?.performedExerciseId, porLado: !!ex.pesoPorLado })

/** Las series de hoy que cuentan, desde el estado de la pantalla: marcadas, con kg y repeticiones, sin calentamiento. */
export function seriesDeHoy(fila: Record<number, { weight?: string; reps?: string; done?: boolean; tipo?: TipoSerie }> | undefined): SerieContada[] {
  const out: SerieContada[] = []
  for (const s of Object.values(fila || {})) {
    if (!s?.done || esCalentamiento(s)) continue
    const peso = num(s.weight), reps = ent(s.reps)
    if (peso > 0 && reps > 0) out.push({ peso, reps })
  }
  return out
}

/** Series de un registro que cuentan para marcas: hechas, con kg y repeticiones, sin calentamiento. Vacío si el registro no cuenta. */
export function seriesContadas(log: ExerciseLog | undefined | null): SerieContada[] {
  if (!log?.dateDone || !cuentaEnProgreso(log)) return []
  const out: SerieContada[] = []
  for (const s of Object.values(log.sets || {})) {
    if (!s || !serieHecha(s, log) || esCalentamiento(s)) continue
    const peso = num(s.weight), reps = ent(s.reps)
    if (peso > 0 && reps > 0) out.push({ peso, reps })
  }
  return out
}

/** Todo lo registrado antes con kg×reps, ejercicio a ejercicio. `excluir` deja fuera la sesión en curso por su clave. */
export function historialEjercicios(logs: TrainingLogs, plan: Pick<TrainingPlan, 'weeks'> | null | undefined, excluir?: (clave: string) => boolean): EntradaHistorial[] {
  const out: EntradaHistorial[] = []
  for (const [clave, log] of Object.entries(logs || {})) {
    if (excluir?.(clave)) continue
    const m = /^ex_w(\d+)_d(\d+)_r(\d+)$/.exec(clave)
    if (!m || !log?.dateDone) continue
    const ex = plan?.weeks?.[+m[1]]?.days?.[+m[2]]?.exercises?.[+m[3]]
    if (!ex || ex.kind === 'run' || ex.kind === 'libre') continue
    const nombre = (log.substituteName || ex.name || '').trim()
    const series = seriesContadas(log)
    if (!nombre || !series.length) continue
    out.push({ nombre, id: log.sustitucion?.performedExerciseId, porLado: !!(log.porLado || ex.pesoPorLado), fecha: log.dateDone, series })
  }
  return out
}

/** Mejor peso previo por número de repeticiones, para un ejercicio. */
export function mejoresPorRepeticiones(historial: EntradaHistorial[], ejercicio: EjercicioRealizado): Map<number, number> {
  const mejor = new Map<number, number>()
  for (const e of historial) {
    if (!mismoEjercicio(e, ejercicio)) continue
    for (const s of e.series) if (s.peso > (mejor.get(s.reps) ?? 0)) mejor.set(s.reps, s.peso)
  }
  return mejor
}

/**
 * El récord de hoy en un ejercicio, si lo hay: la serie de hoy más pesada que supera la mejor anterior CON LAS MISMAS
 * repeticiones. `hoy` son solo las series de hoy que cuentan (hechas, sin calentamiento).
 */
export function recordDeHoy(ejercicio: EjercicioRealizado, hoy: SerieContada[], historial: EntradaHistorial[]): RecordSerie | null {
  const previo = mejoresPorRepeticiones(historial, ejercicio)
  let r: RecordSerie | null = null
  for (const s of hoy) {
    const antes = previo.get(s.reps)
    if (antes === undefined || s.peso <= antes) continue
    if (!r || s.peso > r.best || (s.peso === r.best && s.reps > r.reps)) r = { nombre: ejercicio.nombre, best: s.peso, reps: s.reps, antes }
  }
  return r
}
