import { ids } from './seed'
import type { FakeSupabase } from './fakeSupabase'

const dia = (haceDias: number) => { const d = new Date(Date.now() - haceDias * 86400000); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

/**
 * Deja una semana ANTERIOR ya hecha para que la sesión de hoy (semana 2) tenga historial con el que compararse: los
 * récords exigen haber registrado antes ese ejercicio con las mismas repeticiones. `previas[ri]` son las series
 * [peso, reps] de esa posición; todas hechas (con la marca por serie, como las guarda la app ahora).
 */
export function conSemanaAnterior(fake: FakeSupabase, previas: Record<number, [string, string][]>) {
  const fila = fake.rows('planes').find(p => p.clientId === ids.client)!
  const semana = fila.plan.P.weeks[0]
  fila.plan.P.weeks = [{ ...semana, label: 'Semana 1', isCurrent: false }, { ...semana, label: 'Semana 2', isCurrent: true }]
  fila.plan.P.fechaInicio = dia(7)
  const logs = Object.fromEntries(Object.entries(previas).map(([ri, series]) => [`ex_w0_d0_r${ri}`, {
    done: true, dateDone: dia(7),
    sets: Object.fromEntries(series.map(([weight, reps], i) => [i, { weight, reps, done: true }])),
  }]))
  fake.seed('registros', { clientId: ids.client, logs, updatedAt: 1 })
}
