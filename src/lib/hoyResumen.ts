// Textos y cuentas de la pantalla "Hoy" del cliente: lo que convierte números sueltos en una frase que se entiende en
// medio segundo ("has hecho 2 de 4", "Muy bien", "Subiendo"). Sin React ni fechas del sistema: se puede probar.
// El tono es de ánimo, nunca de reproche: lo que va mal se dice como "a mejorar" o "vamos a por ello".

import type { TrainingLogs, TrainingPlan } from '../types'

export type Tono = 'ok' | 'neutro' | 'atencion'

/** Sesiones previstas y sesiones cerradas de una semana del plan. Un día sin ejercicios no es una sesión prevista. */
export function semanaResumen(plan: Pick<TrainingPlan, 'weeks'>, logs: TrainingLogs, weekIdx: number): { hechas: number; previstas: number } {
  const days = plan.weeks?.[weekIdx]?.days ?? []
  let previstas = 0, hechas = 0
  days.forEach((d, di) => {
    const exs = d.exercises ?? []
    if (exs.length === 0) return
    previstas++
    const cerrada = !!logs[`finished_w${weekIdx}_d${di}`]?.sessionFinished
    if (cerrada || exs.every((_, ri) => logs[`ex_w${weekIdx}_d${di}_r${ri}`]?.done)) hechas++
  })
  return { hechas, previstas }
}

/** Frase de la semana para el cliente, o null si no hay sesiones previstas. */
export function fraseSemana(hechas: number, previstas: number): { texto: string; tono: Tono } | null {
  if (previstas <= 0) return null
  if (hechas >= previstas) return { texto: 'Semana completada. Buen trabajo.', tono: 'ok' }
  if (hechas === 0) return { texto: previstas === 1 ? 'Una sesión esta semana' : `${previstas} sesiones esta semana`, tono: 'neutro' }
  if (hechas === previstas - 1) return { texto: `Has hecho ${hechas} de ${previstas}. Te falta 1 para cerrar la semana.`, tono: 'neutro' }
  return { texto: `Has hecho ${hechas} de ${previstas} esta semana`, tono: 'neutro' }
}

export function fraseRacha(dias: number): { texto: string; tono: Tono } {
  if (dias <= 0) return { texto: 'Empieza hoy', tono: 'neutro' }
  if (dias === 1) return { texto: '1 día', tono: 'neutro' }
  return { texto: `${dias} días seguidos`, tono: dias >= 3 ? 'ok' : 'neutro' }
}

export function fraseAdherencia(pct: number | null): { texto: string; tono: Tono } {
  if (pct === null) return { texto: 'Aún sin datos', tono: 'neutro' }
  if (pct >= 85) return { texto: 'Muy bien', tono: 'ok' }
  if (pct >= 60) return { texto: 'Bien', tono: 'ok' }
  if (pct >= 30) return { texto: 'A mejorar', tono: 'atencion' }
  return { texto: 'Vamos a por ello', tono: 'atencion' }
}

export function tendenciaFuerza(pct: number | null): { flecha: '↑' | '↓' | '↔'; texto: string; tono: Tono } {
  if (pct === null) return { flecha: '↔', texto: 'Aún sin datos', tono: 'neutro' }
  if (Math.abs(pct) < 1) return { flecha: '↔', texto: 'Estable', tono: 'neutro' }
  return pct > 0 ? { flecha: '↑', texto: 'Subiendo', tono: 'ok' } : { flecha: '↓', texto: 'Bajando', tono: 'atencion' }
}

/** Nombre de pila de quien deja la nota ("Javier Quiñones" → "Javier"); vacío si no se conoce. */
export function nombreDePila(nombre?: string | null): string {
  return (nombre ?? '').trim().split(/\s+/)[0] ?? ''
}

/** Cómo llamar al cliente en un mensaje que se le manda («Hola María»), nunca por nombre y apellidos.
 *  Si hay apellido aparte, `name` ya es el nombre de pila y se respeta entero («María José», «José Luis»); si todo
 *  está en un solo campo («María García»), se toma el nombre de pila con `nombreDePila`. */
export function nombreParaMensaje(c: { name?: string | null; surname?: string | null }): string {
  const nombre = (c.name ?? '').trim()
  return (c.surname ?? '').trim() ? nombre : nombreDePila(nombre)
}

export interface Celebracion { icono: 'trofeo' | 'llama' | 'semana'; texto: string }

/** Frase de racha al cerrar una sesión: los hitos (una semana, dos, un mes) se dicen con nombre; null si aún no hay racha. */
export function fraseRachaAlTerminar(dias: number): string | null {
  if (dias < 2) return null
  if (dias === 7) return 'Una semana seguida. Eso es constancia.'
  if (dias === 14) return 'Dos semanas seguidas. Ya es un hábito.'
  if (dias === 30) return 'Un mes entero sin fallar. Enhorabuena.'
  return `Racha de ${dias} días`
}

/** Lo que se celebra al terminar una sesión, en orden de mayor a menor alegría: récords, semana cerrada, racha. */
export function celebraciones(p: { records: { name: string; best: number; reps?: number }[]; semanaCompleta: boolean; racha: number; semanasSeguidas?: number }): Celebracion[] {
  const out: Celebracion[] = []
  if (p.records.length === 1) out.push({ icono: 'trofeo', texto: `Récord nuevo en ${p.records[0].name}: ${String(p.records[0].best).replace('.', ',')} kg${p.records[0].reps ? ` × ${p.records[0].reps}` : ''}` })
  else if (p.records.length > 1) out.push({ icono: 'trofeo', texto: `${p.records.length} récords nuevos: ${p.records.slice(0, 2).map(r => r.name).join(' y ')}${p.records.length > 2 ? '…' : ''}` })
  if (p.semanaCompleta) out.push({ icono: 'semana', texto: (p.semanasSeguidas ?? 0) >= 2 ? `Semana completada: ${p.semanasSeguidas} semanas completas seguidas` : 'Semana completada. Buen trabajo.' })
  const racha = fraseRachaAlTerminar(p.racha)
  if (racha) out.push({ icono: 'llama', texto: racha })
  return out
}

/** Semanas completas seguidas que acaban en `weekIdx` (si esa aún no está completa, cuentan las anteriores). */
export function semanasCompletasSeguidas(plan: Pick<TrainingPlan, 'weeks'>, logs: TrainingLogs, weekIdx: number): number {
  const completa = (w: number) => { const s = semanaResumen(plan, logs, w); return s.previstas > 0 && s.hechas >= s.previstas }
  let n = 0
  for (let w = completa(weekIdx) ? weekIdx : weekIdx - 1; w >= 0 && completa(w); w--) n++
  return n
}

/**
 * Lo que se le dice al cliente al cerrar el entreno sobre el guardado. No afirma que el entrenador ya lo tiene si aún
 * no se ha subido: `guardado` es el estado de sincronización de ClientView (null = no se sabe, p. ej. el panel del
 * entrenador registrando por el cliente). `pendiente` pinta el aviso como algo por resolver.
 */
export function mensajeGuardado(g: { state: 'idle' | 'saving' | 'saved' | 'error' | 'offline'; pendingCount: number } | null): { texto: string; pendiente: boolean } {
  const normal = { texto: 'Tu entrenador verá tu sesión.', pendiente: false }
  if (!g) return normal
  if (g.state === 'saving') return { texto: 'Subiendo tu sesión…', pendiente: true }
  if (g.pendingCount > 0 || g.state === 'offline') return { texto: 'Tu sesión está guardada en este dispositivo. Tu entrenador la verá cuando se suba.', pendiente: true }
  if (g.state === 'error') return { texto: 'No se ha podido subir tu sesión. Revisa la conexión y vuelve a intentarlo.', pendiente: true }
  return normal
}
