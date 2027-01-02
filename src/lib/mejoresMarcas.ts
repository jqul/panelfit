import type { TrainingLogs, TrainingPlan } from '../types'
import { historialEjercicios, normalizarNombre } from './marcasSeries'

// Mejores marcas por ejercicio: las tres mejores sesiones (por peso, y a igual peso por repeticiones), con 🥇🥈🥉.
// Se cuentan por sesión (el mejor set de cada día), así el podio no son tres series del mismo día. `desde` limita
// a un periodo ("este año"). Las carreras no cuentan (van en Cardio). Qué series cuentan: ver lib/marcasSeries.

export interface Marca { peso: number; reps: number; fecha: string }
export interface MarcasEjercicio { nombre: string; podio: Marca[] }

const mejor = (a: Marca, b: Marca) => b.peso - a.peso || b.reps - a.reps || a.fecha.localeCompare(b.fecha)

export function mejoresMarcas(logs: TrainingLogs, plan: TrainingPlan | null | undefined, desde?: string): MarcasEjercicio[] {
  // Qué series cuentan (hechas, con kg y repeticiones, sin calentamiento, sin «No contar en el progreso») y qué es «el
  // mismo ejercicio» lo decide lib/marcasSeries, igual que el cierre del entreno: así Progreso y el cierre no se contradicen.
  const porEjercicio = new Map<string, { nombre: string; dias: Map<string, Marca> }>() // ejercicio → fecha → mejor set de ese día
  for (const e of historialEjercicios(logs, plan)) {
    if (desde && e.fecha < desde) continue
    const clave = `${e.id ?? normalizarNombre(e.nombre)}|${e.porLado ? 'lado' : 'total'}`
    const entrada = porEjercicio.get(clave) ?? { nombre: e.nombre, dias: new Map<string, Marca>() }
    porEjercicio.set(clave, entrada)
    for (const s of e.series) {
      const actual = entrada.dias.get(e.fecha)
      const nueva = { peso: s.peso, reps: s.reps, fecha: e.fecha }
      if (!actual || mejor(nueva, actual) < 0) entrada.dias.set(e.fecha, nueva)
    }
  }
  return [...porEjercicio.values()]
    .map(({ nombre, dias }) => ({ nombre, podio: [...dias.values()].sort(mejor).slice(0, 3) }))
    .sort((a, b) => b.podio[0].peso - a.podio[0].peso || a.nombre.localeCompare(b.nombre, 'es'))
}
