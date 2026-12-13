import type { TrainingPlan } from '../../../types'

// Pestaña Plan → si el cliente puede pasar a otras semanas de su plan (anteriores y siguientes) además de la actual.
// Apagado por defecto: el entrenador decide cliente a cliente cuándo enseñar lo que viene. Es de presentación, no de
// seguridad: la app del cliente ya recibe el plan entero.
export function SemanasVisiblesPlan({ plan, onPlanChange }: { plan: TrainingPlan; onPlanChange: (p: TrainingPlan) => void }) {
  if ((plan.weeks?.length ?? 0) < 2) return null
  const activo = !!plan.verOtrasSemanas
  return (
    <section aria-label="Semanas visibles para el cliente" className="flex-shrink-0 mb-3 px-4 py-3 bg-card border border-border rounded-2xl">
      <div className="flex items-center gap-3 flex-wrap">
        <p className="text-sm font-semibold flex-1 min-w-[12rem]">
          👀 Que el cliente vea las demás semanas
          <span className="block text-[11px] text-muted font-normal">
            {activo ? 'Puede hojear las semanas anteriores y siguientes (solo para consultar; entrena la actual).' : 'Solo ve la semana que le toca.'}
          </span>
        </p>
        <button type="button" role="switch" aria-checked={activo} aria-label="El cliente puede ver las demás semanas"
          onClick={() => onPlanChange({ ...plan, verOtrasSemanas: !activo })}
          className={`px-3 py-1.5 rounded-xl text-xs font-semibold border ${activo ? 'bg-ink text-white border-ink' : 'border-border text-muted hover:text-ink'}`}>
          {activo ? 'Sí' : 'No'}
        </button>
      </div>
    </section>
  )
}
