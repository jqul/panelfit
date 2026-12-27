import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { movekitEnPanel } from '../lib/imagenesMovekit'

// Una sola consulta por entrenador y sesión: la biblioteca monta muchas tarjetas, pero el interruptor se lee una vez.
const consultas = new Map<string, Promise<boolean>>()

/** ¿Tiene este entrenador activados los vídeos de MoveKit en su panel? (solo uso personal; ver lib/imagenesMovekit.ts) */
export function useMovekitEntrenador(trainerId?: string): boolean {
  const [activo, setActivo] = useState(false)
  useEffect(() => {
    if (!trainerId) return
    let vigente = true
    let p = consultas.get(trainerId)
    if (!p) {
      p = Promise.resolve(supabase.from('entrenadores').select('profile').eq('uid', trainerId).maybeSingle())
        .then(({ data }) => movekitEnPanel(data?.profile), () => false)
      consultas.set(trainerId, p)
    }
    p.then(v => { if (vigente) setActivo(v) })
    return () => { vigente = false }
  }, [trainerId])
  return activo
}
