// Análisis de técnica por vídeo (lib/tecnica): tipos comunes y qué ejercicios se pueden analizar.

export type TipoLevantamiento = 'sentadilla' | 'banca' | 'muerto'
export const NOMBRE_LEVANTAMIENTO: Record<TipoLevantamiento, string> = { sentadilla: 'Sentadilla', banca: 'Press banca', muerto: 'Peso muerto' }

/** Punto del cuerpo en la imagen (0..1) con su visibilidad, y en 3D aproximado (metros). */
export interface PuntoCuerpo { x: number; y: number; z: number; visibility: number }
export interface FotogramaCuerpo { t: number; lm: PuntoCuerpo[]; w: PuntoCuerpo[] }
export interface Cuerpo { ancho: number; alto: number; frames: FotogramaCuerpo[] }
/** Recorrido del centro del disco, en píxeles del vídeo. `d` es el diámetro del disco en píxeles. */
export interface Barra { fps: number; d: number; pts: { t: number; x: number; y: number; s: number }[] }

/** Qué levantamiento es, por el nombre del ejercicio; null si no es uno de los tres con barra que sabemos medir. */
export function levantamientoDe(nombre: string): TipoLevantamiento | null {
  const n = nombre.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  if (/mancuern|dumbbell|kettlebell|maquina|multipower|smith|polea|banda|una pierna|unilateral/.test(n)) return null
  if (/peso muerto|deadlift/.test(n)) return /rumano|romanian|rdl|rigidas?/.test(n) ? null : 'muerto'
  if (/sentadilla|squat/.test(n)) return /bulgara|goblet|hack|split|salto|jump|copa|sissy|cosaca|pistol|isometric/.test(n) ? null : 'sentadilla'
  if (/\bbanca\b|bench press/.test(n)) return /inclinad|declinad|incline|decline/.test(n) ? null : 'banca'
  return null
}

/** ¿Se le ofrece al cliente analizar este ejercicio en su móvil? Solo si el entrenador lo activó en su plan y es uno de los tres que sabemos medir. */
export const tecnicaParaCliente = (plan: { tecnicaCliente?: boolean } | null | undefined, ejercicio: string): boolean =>
  !!plan?.tecnicaCliente && levantamientoDe(ejercicio) !== null

/** Lo que se guarda en la tabla analisis_tecnica (privada del entrenador salvo que la comparta): números, nunca el vídeo. */
export interface RepGuardada { n: number; nota: number; velocidad: number; recorrido: number; pausa?: number; aviso?: string }
export interface AnalisisGuardado { fecha: string; tipo: TipoLevantamiento; reps: RepGuardada[] }

/** "5 reps · nota 95 · 0,46 m/s" */
export function resumenAnalisis(a: AnalisisGuardado): string {
  const n = a.reps.length
  if (!n) return 'sin repeticiones'
  const media = (f: (r: RepGuardada) => number) => a.reps.reduce((s, r) => s + f(r), 0) / n
  return `${n} ${n === 1 ? 'rep' : 'reps'} · nota ${Math.round(media(r => r.nota))} · ${media(r => r.velocidad).toFixed(2).replace('.', ',')} m/s`
}
/** El aviso que más se repite en la serie, si hay alguno. */
export function avisoPrincipal(a: AnalisisGuardado): string | null {
  const c = new Map<string, number>()
  for (const r of a.reps) if (r.aviso) c.set(r.aviso, (c.get(r.aviso) ?? 0) + 1)
  return [...c.entries()].sort((x, y) => y[1] - x[1])[0]?.[0] ?? null
}
