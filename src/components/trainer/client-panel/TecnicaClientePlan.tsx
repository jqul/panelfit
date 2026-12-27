import type { TrainingPlan } from '../../../types'
import { levantamientoDe } from '../../../lib/tecnica/tipos'

// Pestaña Plan → si el cliente puede analizar en su móvil sus series de sentadilla, press banca y peso muerto.
// Apagado por defecto: lo decide el entrenador cliente a cliente, porque el cliente verá notas y avisos sin que antes
// pase por él. El análisis se hace en el móvil del cliente y no se guarda ni se envía: es de presentación, no de seguridad.
// Solo sale si el plan tiene alguno de esos tres ejercicios.
export function TecnicaClientePlan({ plan, onPlanChange }: { plan: TrainingPlan; onPlanChange: (p: TrainingPlan) => void }) {
  const hay = (plan.weeks ?? []).some(w => w.days?.some(d => d.exercises?.some(e => levantamientoDe(e.name))))
  if (!hay && !plan.tecnicaCliente) return null
  const activo = !!plan.tecnicaCliente
  return (
    <section aria-label="Análisis de técnica del cliente" className="flex-shrink-0 mb-3 px-4 py-3 bg-card border border-border rounded-2xl">
      <div className="flex items-center gap-3 flex-wrap">
        <p className="text-sm font-semibold flex-1 min-w-[12rem]">
          📐 Que el cliente analice su técnica
          <span className="block text-[11px] text-muted font-normal">
            {activo ? 'En sentadilla, banca y muerto ve el análisis de su serie al momento (beta, solo en su móvil: no se guarda ni te llega).' : 'No ve el análisis: lo haces tú desde Progreso → Vídeos.'}
          </span>
        </p>
        <button type="button" role="switch" aria-checked={activo} aria-label="El cliente puede analizar su técnica"
          onClick={() => onPlanChange({ ...plan, tecnicaCliente: !activo || undefined })}
          className={`px-3 py-1.5 rounded-xl text-xs font-semibold border ${activo ? 'bg-ink text-white border-ink' : 'border-border text-muted hover:text-ink'}`}>
          {activo ? 'Sí' : 'No'}
        </button>
      </div>
    </section>
  )
}
