// Velocidad de barra (VBT) que el cliente APUNTA A MANO (m/s del velocímetro que use). Esto no es una medición de
// PanelFit: es un dato escrito por la persona. No debe mezclarse con las medidas del análisis de técnica por vídeo
// (lib/tecnica, tabla analisis_tecnica) ni con las de un sensor externo: `LogSet.velocity` es solo entrada manual.
//
// Lógica pura (sin React ni red): validación de lo escrito, qué series cuentan para el perfil carga-velocidad,
// cuándo hay datos suficientes para estimar y qué se sugiere. Los criterios de calidad son de PanelFit y NO están
// validados con datos propios: están para no dar un número cuando los datos no alcanzan, no para afinarlo.
import type { TrainingLogs, TrainingPlan } from '../types'
import { estimateVelocityProfile, type VelocityPoint } from './strength'
import { levantamientoDe, type TipoLevantamiento } from './tecnica/tipos'

// ── Lo que se escribe ───────────────────────────────────────

/** Velocidad media de barra plausible, en m/s. Fuera de aquí casi seguro es una errata (0,5 → «5», «45»). */
export const VELOCIDAD_MIN = 0.05
export const VELOCIDAD_MAX = 2.5

export type LecturaVelocidad = { ok: true; valor: number | undefined } | { ok: false; error: string }

/**
 * Lee lo que el cliente escribió. Coma o punto decimal por igual. Vacío = quitar la velocidad (`valor: undefined`).
 * Todo lo demás que no sea un número razonable es un error que se le enseña: nunca se borra un dato en silencio.
 */
export function leerVelocidad(texto: string): LecturaVelocidad {
  const t = texto.trim()
  if (t === '') return { ok: true, valor: undefined }
  if (!/^(\d+[.,]?\d*|[.,]\d+)$/.test(t)) return { ok: false, error: 'Escribe un número, por ejemplo 0,45.' }
  const n = Math.round(Number(t.replace(',', '.')) * 100) / 100
  if (!Number.isFinite(n) || n <= 0) return { ok: false, error: 'La velocidad tiene que ser mayor que 0.' }
  if (n < VELOCIDAD_MIN || n > VELOCIDAD_MAX) return { ok: false, error: `Velocidad fuera de lo normal (entre ${String(VELOCIDAD_MIN).replace('.', ',')} y ${String(VELOCIDAD_MAX).replace('.', ',')} m/s). Revisa la coma.` }
  return { ok: true, valor: n }
}

/** Un valor ya guardado, ¿es utilizable para calcular? (por si hay datos viejos sin validar) */
export const velocidadValida = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= VELOCIDAD_MIN && v <= VELOCIDAD_MAX

// ── Para qué ejercicios se estima ───────────────────────────

/**
 * Umbral de velocidad mínima (MVT) con el que se extrapola el 1RM. Solo para los levantamientos de barra con parámetro
 * propio: en el resto NO se estima (anotar la velocidad y ver la pérdida dentro de la serie sí se puede en cualquiera).
 *
 * Procedencia (honesta): son valores de trabajo, no validados con datos de PanelFit. La literatura da umbrales que
 * cambian según ejercicio y variante, con más error en tren inferior que en banca, y fiabilidad pobre en peso muerto,
 * por eso el peso muerto queda fuera. Sentadilla 0,30 m/s es la referencia usada por un estudio de 2024 (Sport Sciences
 * for Health, doi 10.1007/s11332-024-01201-z). Banca 0,20 m/s es el valor que la app ya usaba, sin fuente comprobada.
 */
export const MVT_POR_LEVANTAMIENTO: Partial<Record<TipoLevantamiento, number>> = { sentadilla: 0.3, banca: 0.2 }

// Los umbrales solo valen para el levantamiento COMPETITIVO con barra. `levantamientoDe` (análisis por vídeo) es más amplio:
// da por sentadilla «Sentadilla frontal» o «Sentadilla con pausa» y por banca «Press banca con agarre cerrado». Para estimar
// por velocidad se exige el nombre exacto de la versión base (lista cerrada): ante la duda, mejor no estimar que estimar mal.
const NOMBRES_SENTADILLA = /^(sentadilla|sentadilla con barra|sentadilla con barra \(back squat\)|sentadilla trasera|sentadilla trasera con barra|back squat|barbell back squat|squat|barbell squat)$/
const NOMBRES_BANCA = /^(press (de )?banca|press (de )?banca plano|press (de )?banca con barra|press (de )?banca plano con barra|banca|banca plana|bench press|barbell bench press|flat bench press)$/

/** Levantamiento con parámetro de estimación, o null (carrera, curl, peso muerto, mancuernas, variantes de cualquier tipo…). */
export function levantamientoVbt(nombre: string): TipoLevantamiento | null {
  const n = nombre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
  const t = levantamientoDe(nombre)
  if (t === 'sentadilla' && NOMBRES_SENTADILLA.test(n)) return t
  if (t === 'banca' && NOMBRES_BANCA.test(n)) return t
  return null
}

// ── Qué series cuentan ──────────────────────────────────────

const mismo = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()
const kg = (s: string) => { const n = parseFloat(String(s).replace(',', '.')); return Number.isFinite(n) ? n : 0 }

/**
 * Parejas (peso, velocidad) de un ejercicio sacadas de los registros. Cuentan solo las series normales con una
 * velocidad válida: no los calentamientos, dropsets ni series al fallo (a la misma carga van a otra velocidad), y lo hecho
 * en una sustitución cuenta para el ejercicio que de verdad se hizo, no para el que decía el plan.
 * `solo` / `excluir`: una fecha (AAAA-MM-DD) para pedir solo hoy o solo lo anterior.
 */
export function puntosCargaVelocidad(
  plan: Pick<TrainingPlan, 'weeks'>, logs: TrainingLogs, nombre: string, filtro?: { solo?: string; excluir?: string },
): VelocityPoint[] {
  const puntos: VelocityPoint[] = []
  plan.weeks.forEach((week, wi) => week.days.forEach((d, di) => d.exercises.forEach((planEx, ei) => {
    const log = logs[`ex_w${wi}_d${di}_r${ei}`]
    if (!log?.dateDone) return
    if (!mismo(log.substituteName || planEx.name, nombre)) return
    if (filtro?.solo && log.dateDone !== filtro.solo) return
    if (filtro?.excluir && log.dateDone === filtro.excluir) return
    Object.values(log.sets || {}).forEach(s => {
      if (s.tipo) return // calentamiento, dropset o al fallo
      const peso = kg(s.weight)
      if (peso > 0 && velocidadValida(s.velocity)) puntos.push({ weight: peso, velocity: s.velocity })
    })
  })))
  return puntos
}

// ── Cuándo hay datos para estimar ───────────────────────────

export interface PerfilVbt {
  /** 1RM estimado extrapolando la recta al MVT. null si los datos no alcanzan. Es una estimación, no un 1RM medido. */
  oneRM: number | null
  /** Cargas distintas usadas y ajuste de la recta (R², 0–1) */
  cargas: number
  r2: number | null
  /** Por qué no hay estimación (para enseñarlo o para los tests) */
  motivo: 'sin_parametro' | 'pocas_cargas' | 'cargas_juntas' | 'ajuste_malo' | 'pendiente' | 'extrapola_mucho' | null
}

export const MIN_CARGAS = 3
export const SEPARACION_MIN = 0.2 // (más pesada − más ligera) / más pesada
export const R2_MIN = 0.85
export const EXTRAPOLACION_MAX = 1.5 // el 1RM estimado no puede pasar de 1,5 veces la carga más pesada medida

/** Perfil carga-velocidad de un ejercicio con los criterios de calidad. Sin parámetro para el ejercicio, no estima. */
export function perfilVbt(nombre: string, puntos: VelocityPoint[]): PerfilVbt {
  const tipo = levantamientoVbt(nombre)
  const nulo = (motivo: PerfilVbt['motivo'], cargas = 0, r2: number | null = null): PerfilVbt => ({ oneRM: null, cargas, r2, motivo })
  if (!tipo) return nulo('sin_parametro')
  const mvt = MVT_POR_LEVANTAMIENTO[tipo]!

  // Una velocidad por carga (la media), como en el ajuste
  const porCarga = new Map<number, number[]>()
  puntos.filter(p => p.weight > 0 && velocidadValida(p.velocity)).forEach(p => porCarga.set(p.weight, [...(porCarga.get(p.weight) ?? []), p.velocity]))
  const medias = [...porCarga.entries()].map(([weight, vs]) => ({ weight, velocity: vs.reduce((a, b) => a + b, 0) / vs.length }))
  if (medias.length < MIN_CARGAS) return nulo('pocas_cargas', medias.length)
  const pesos = medias.map(m => m.weight), max = Math.max(...pesos), min = Math.min(...pesos)
  if ((max - min) / max < SEPARACION_MIN) return nulo('cargas_juntas', medias.length)

  const ajuste = estimateVelocityProfile(medias, mvt)
  if (ajuste.slope === null || ajuste.oneRM === null) return nulo('pendiente', medias.length)
  if (ajuste.slope >= 0) return nulo('pendiente', medias.length) // más peso tiene que ir más lento

  const n = medias.length, mediaW = pesos.reduce((a, b) => a + b, 0) / n
  const a = mediaW - ajuste.slope * (medias.reduce((s, m) => s + m.velocity, 0) / n)
  const ssTot = medias.reduce((s, m) => s + (m.weight - mediaW) ** 2, 0)
  const ssRes = medias.reduce((s, m) => s + (m.weight - (a + ajuste.slope! * m.velocity)) ** 2, 0)
  const r2 = ssTot === 0 ? 0 : Math.round((1 - ssRes / ssTot) * 100) / 100
  if (r2 < R2_MIN) return nulo('ajuste_malo', n, r2)
  if (ajuste.oneRM > max * EXTRAPOLACION_MAX) return nulo('extrapola_mucho', n, r2)
  return { oneRM: ajuste.oneRM, cargas: n, r2, motivo: null }
}

/** Texto corto de por qué no hay estimación, para enseñarlo en una línea. */
export const MOTIVO_SIN_ESTIMACION: Record<NonNullable<PerfilVbt['motivo']>, string> = {
  sin_parametro: 'Este ejercicio no tiene estimación por velocidad.',
  pocas_cargas: `Hacen falta velocidades de al menos ${MIN_CARGAS} cargas distintas.`,
  cargas_juntas: 'Las cargas están demasiado juntas para estimar.',
  ajuste_malo: 'Las velocidades no siguen una línea clara con la carga.',
  pendiente: 'Con más peso la velocidad no baja: revisa los datos.',
  extrapola_mucho: 'Habría que extrapolar demasiado por encima de tu carga más pesada.',
}
