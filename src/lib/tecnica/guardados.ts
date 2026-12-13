// Los análisis de técnica guardados (tabla analisis_tecnica). Son del entrenador; el cliente solo lee los compartidos
// (lo decide la base de datos, no esta pantalla). En la demo, en memoria.
import { supabase } from '../supabase'
import { logError } from '../errors'
import type { AnalisisGuardado, TipoLevantamiento } from './tipos'

export interface AnalisisFila extends AnalisisGuardado { id: string; ejercicio: string; videoId: string | null; compartido: boolean }

interface Fila { id: string; ejercicio: string; fecha: string; tipo: TipoLevantamiento; resumen: { reps: AnalisisGuardado['reps'] }; video_feedback_id: string | null; visible_cliente: boolean }
const deFila = (f: Fila): AnalisisFila => ({ id: f.id, ejercicio: f.ejercicio, fecha: f.fecha, tipo: f.tipo, reps: f.resumen?.reps ?? [], videoId: f.video_feedback_id, compartido: f.visible_cliente })

const esDemo = (id: string) => id.startsWith('demo-client-')
const demo = new Map<string, AnalisisFila[]>([['demo-client-001', [{
  id: 'demo-at-1', ejercicio: 'Press banca', fecha: new Date(Date.now() - 3 * 86400000).toLocaleDateString('sv'), tipo: 'banca', videoId: null, compartido: true,
  reps: [{ n: 1, nota: 100, velocidad: .31, recorrido: 41, pausa: .9 }, { n: 2, nota: 100, velocidad: .28, recorrido: 41, pausa: .8 }, { n: 3, nota: 92, velocidad: .22, recorrido: 40, pausa: .6, aviso: 'No despegar la cadera del banco' }],
}]]])

export async function leerAnalisis(clientId: string): Promise<AnalisisFila[]> {
  if (esDemo(clientId)) return demo.get(clientId) ?? []
  const { data, error } = await supabase.from('analisis_tecnica').select('*').eq('client_id', clientId).order('created_at', { ascending: false }).limit(50)
  if (error) { logError('tecnica:leer', error); return [] }
  return ((data ?? []) as Fila[]).map(deFila)
}

export async function guardarAnalisis(clientId: string, ejercicio: string, a: AnalisisGuardado, videoId: string | null): Promise<AnalisisFila | null> {
  if (esDemo(clientId)) {
    const f: AnalisisFila = { ...a, id: `demo-at-${Date.now()}`, ejercicio, videoId, compartido: false }
    demo.set(clientId, [f, ...(demo.get(clientId) ?? [])])
    return f
  }
  const { data, error } = await supabase.from('analisis_tecnica')
    .insert({ client_id: clientId, ejercicio: ejercicio.slice(0, 120), fecha: a.fecha, tipo: a.tipo, resumen: { reps: a.reps }, video_feedback_id: videoId }).select('*').single()
  if (error) { logError('tecnica:guardar', error); return null }
  return deFila(data as Fila)
}

export async function compartirAnalisis(clientId: string, id: string, compartido: boolean): Promise<boolean> {
  if (esDemo(clientId)) { demo.set(clientId, (demo.get(clientId) ?? []).map(f => f.id === id ? { ...f, compartido } : f)); return true }
  const { error } = await supabase.from('analisis_tecnica').update({ visible_cliente: compartido }).eq('id', id)
  if (error) logError('tecnica:compartir', error)
  return !error
}

export async function borrarAnalisis(clientId: string, id: string): Promise<boolean> {
  if (esDemo(clientId)) { demo.set(clientId, (demo.get(clientId) ?? []).filter(f => f.id !== id)); return true }
  const { error } = await supabase.from('analisis_tecnica').delete().eq('id', id)
  if (error) logError('tecnica:borrar', error)
  return !error
}
