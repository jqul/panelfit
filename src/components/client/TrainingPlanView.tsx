import { useState, lazy, Suspense } from 'react'
import { resumenSeries } from '../../lib/backoff'
import { ChevronDown, ChevronUp, ChevronLeft, ChevronRight, Play, Dumbbell, Info, Flame, X, Calculator } from 'lucide-react'
import { TrainingPlan, TrainingLogs } from '../../types'
import { usePrefetchActiveWorkout } from './ActiveWorkoutLazy'
import { useSesionEnCurso } from './SesionEnCurso'
import { VideoModal } from './VideoModal'
import { CalculadoraDiscos } from './CalculadoraDiscos'
import { DEFAULT_SERIES_TYPES, type SeriesTypeDef } from '../trainer/training-plan-editor/seriesTypesData'
import { getEffectiveWeekIdx } from '../../lib/planWeek'
import { fechaSesion, lunesDeSemana, sumarDias } from '../../lib/fechasPlan'
import { Modal } from '../shared/Modal'
import { VueltaCalma } from './active-workout/VueltaCalma'

// El calendario solo se abre desde su botón: se descarga entonces.
const CalendarioTab = lazy(() => import('./CalendarioTab').then(m => ({ default: m.CalendarioTab })))

interface Props {
  plan: TrainingPlan
  logs: TrainingLogs
  seriesTypes?: SeriesTypeDef[]
  clientId?: string
  view?: 'semana' | 'calendario'
  onViewChange?: (v: 'semana' | 'calendario') => void
}

const diaCorto = (f: string) => new Date(f + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })

function getYTId(url: string) {
  const m = url?.match(/(?:youtu\.be\/|v=|embed\/)([a-zA-Z0-9_-]{11})/)
  return m ? m[1] : null
}

// ── Modal info tipo de serie ──────────────────────────────
function SeriesTypeInfoModal({ type, onClose }: { type: SeriesTypeDef; onClose: () => void }) {
  return (
    <Modal open plain onClose={onClose} ariaLabel={`Tipo de serie: ${type.label}`} maxWidth="max-w-sm">
      <div className="p-6 space-y-4 overflow-y-auto">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="text-3xl">{type.emoji}</span>
            <div>
              <h3 className="font-serif font-bold text-lg">{type.label}</h3>
              <p className="text-xs text-muted">{type.desc}</p>
            </div>
          </div>
          <button onClick={onClose} aria-label="Cerrar" className="p-2 rounded-xl hover:bg-bg-alt text-muted flex-shrink-0">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="bg-bg border border-border rounded-2xl p-4">
          <p className="text-sm leading-relaxed text-muted">{type.detail}</p>
        </div>
        <button onClick={onClose}
          className="w-full py-3 bg-ink text-white rounded-2xl font-bold text-sm">
          Entendido
        </button>
      </div>
</Modal>
  )
}

export function TrainingPlanView({ plan, logs, seriesTypes, clientId, view = 'semana', onViewChange }: Props) {
  usePrefetchActiveWorkout()
  // El entreno se abre en ClientView (SesionEnCurso): así sigue abierto, en la barra, aunque se cambie de pestaña
  const sesionEnCurso = useSesionEnCurso()
  const [openDays, setOpenDays] = useState<Record<string, boolean>>({})
  const [videoUrl, setVideoUrl] = useState<string | null>(null)
  const [seriesInfoModal, setSeriesInfoModal] = useState<SeriesTypeDef | null>(null)
  const [calcWeight, setCalcWeight] = useState<number | null>(null)

  const allSeriesTypes = seriesTypes?.length ? seriesTypes : DEFAULT_SERIES_TYPES

  // Si el entrenador lo permite (plan.verOtrasSemanas), se puede hojear el resto de semanas del plan. Solo se entrena la
  // actual: empezar una futura dejaría los registros en una semana que aún no ha llegado.
  const actual = getEffectiveWeekIdx(plan, logs)
  const [elegida, setElegida] = useState<number | null>(null)
  const numSemanas = plan.weeks?.length ?? 0
  const puedeHojear = !!plan.verOtrasSemanas && numSemanas > 1
  const weekIdx = puedeHojear && elegida !== null && elegida < numSemanas ? elegida : actual
  const currentWeek = plan.weeks?.[weekIdx]
  const otraSemana = weekIdx !== actual
  const lunes = lunesDeSemana(plan, weekIdx)

  if (!currentWeek) return (
    <div className="p-8 text-center text-muted">
      <Dumbbell className="w-10 h-10 mx-auto mb-3 opacity-30" />
      <p className="font-serif text-lg">Sin plan asignado</p>
      <p className="text-sm mt-1">Tu entrenador aún no ha creado tu rutina.</p>
    </div>
  )

  return (
    <div className="pb-24">
      {videoUrl && <VideoModal url={videoUrl} onClose={() => setVideoUrl(null)} />}
      {seriesInfoModal && <SeriesTypeInfoModal type={seriesInfoModal} onClose={() => setSeriesInfoModal(null)} />}
      {calcWeight !== null && (
        <CalculadoraDiscos pesoObjetivo={calcWeight} onClose={() => setCalcWeight(null)} />
      )}

      {/* Rutina / Calendario: dónde toca entrenar y dónde se ha entrenado */}
      {onViewChange && (
        <div className="px-4 pt-4">
          <div className="grid grid-cols-2 gap-1 p-1 bg-bg-alt rounded-xl" role="tablist" aria-label="Vista de entreno">
            {([{ id: 'semana', label: puedeHojear ? 'Rutina' : 'Esta semana' }, { id: 'calendario', label: 'Calendario' }] as const).map(v => (
              <button key={v.id} role="tab" aria-selected={view === v.id} onClick={() => onViewChange(v.id)}
                className={`py-2 rounded-lg text-sm font-semibold transition-all ${view === v.id ? 'bg-card text-ink shadow-sm' : 'text-muted hover:text-ink'}`}>
                {v.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {view === 'calendario' ? (
        <div className="px-4 pt-4"><Suspense fallback={<p className="py-6 text-sm text-muted">Cargando…</p>}><CalendarioTab logs={logs} plan={plan} clientId={clientId} /></Suspense></div>
      ) : (
      <>
      <div className="px-4 pt-5 pb-3">
        <div className="flex items-center gap-2">
          <div className="flex-1 min-w-0">
            <p className="text-[11px] uppercase tracking-widest text-muted font-bold">
              {weekIdx === actual ? 'Semana actual' : weekIdx < actual ? 'Semana pasada' : weekIdx === actual + 1 ? 'Próxima semana' : 'Más adelante'}
              {puedeHojear && ` · ${weekIdx + 1} de ${numSemanas}`}
            </p>
            <h2 className="font-serif font-bold text-xl mt-0.5">{currentWeek.label}</h2>
            {puedeHojear && lunes && <p className="text-xs text-muted mt-0.5">Del {diaCorto(lunes)} al {diaCorto(sumarDias(lunes, 6))}</p>}
            {currentWeek.rpe && <p className="text-xs text-muted mt-0.5">Intensidad objetivo: {currentWeek.rpe}</p>}
          </div>
          {puedeHojear && (
            <div className="flex gap-1 flex-shrink-0">
              <button type="button" aria-label="Semana anterior" disabled={weekIdx === 0} onClick={() => setElegida(weekIdx - 1)}
                className="p-2.5 rounded-xl border border-border bg-card text-ink disabled:opacity-30"><ChevronLeft className="w-4 h-4" /></button>
              <button type="button" aria-label="Semana siguiente" disabled={weekIdx === numSemanas - 1} onClick={() => setElegida(weekIdx + 1)}
                className="p-2.5 rounded-xl border border-border bg-card text-ink disabled:opacity-30"><ChevronRight className="w-4 h-4" /></button>
            </div>
          )}
        </div>
        {otraSemana && (
          <div className="mt-2 px-3 py-2 bg-bg-alt rounded-xl text-xs text-muted">
            <p>{weekIdx > actual ? 'Vista previa: tu entrenador puede ajustarla antes de que llegue.' : 'Solo para consultar.'}</p>
            <button type="button" onClick={() => setElegida(null)} className="mt-1 font-bold text-accent">Volver a la semana actual</button>
          </div>
        )}
        {currentWeek.isDeload && (
          <div className="mt-2 px-3 py-2 bg-warn/10 border border-warn/20 rounded-xl text-xs text-warn font-medium">
            Semana de descarga: baja un poco la intensidad para recuperar antes del siguiente bloque.
          </div>
        )}
      </div>

      <div className="px-4 space-y-3">
        {currentWeek.days.map((day, di) => {
          const dayKey = `w${weekIdx}_d${di}`
          const done = day.exercises.filter((_, ri) => logs[`ex_${dayKey}_r${ri}`]?.done).length
          const total = day.exercises.length
          const pct = total ? Math.round(done / total * 100) : 0
          const isOpen = openDays[dayKey]
          // El cliente puede terminar la sesión a propósito con ejercicios sin
          // hacer (se acabó el tiempo, etc.) — sin este flag, seguiría apareciendo
          // "Continuar" como si la sesión estuviera a medias en vez de cerrada.
          const finishedEarly = !!logs[`finished_${dayKey}`]?.sessionFinished
          const isComplete = pct === 100 || finishedEarly
          const warmup = day.warmup
          const warmupExercises = day.warmupExercises
          // Cuándo toca (por los días que eligió o porque el entrenador la movió); sin fecha de inicio, nada.
          const fecha = fechaSesion(plan, weekIdx, di)
          const movida = !!plan.fechasSesion?.[dayKey]

          return (
            <div key={di} className={`bg-card border rounded-2xl overflow-hidden transition-all ${isComplete ? 'border-ok/40' : 'border-border'}`}>
              <div className="flex items-center gap-3 px-4 py-4">
                <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm flex-shrink-0 ${
                  isComplete ? 'bg-ok text-white' : pct > 0 ? 'bg-accent/10 text-accent border-2 border-accent/30' : 'bg-bg-alt text-muted'
                }`}>
                  {isComplete ? '✓' : di + 1}
                </div>
                <div className="flex-1 min-w-0" onClick={() => setOpenDays(p => ({ ...p, [dayKey]: !p[dayKey] }))}>
                  {fecha && (
                    <p className={`text-[11px] font-bold uppercase tracking-wider ${movida ? 'text-accent' : 'text-muted'}`}>
                      {new Date(fecha + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'short' })}
                      {movida && ' · cambiada por tu entrenador'}
                    </p>
                  )}
                  <p className="font-semibold text-sm">{day.title}</p>
                  {day.focus && <p className="text-xs text-muted truncate">{day.focus}</p>}
                  <p className="text-[11px] text-muted mt-0.5">{total} ejercicios{done > 0 ? ` · ${done}/${total} completados` : weekIdx > actual ? '' : weekIdx < actual ? ' · Sin hacer' : ' · Sin empezar'}</p>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  {!otraSemana && <button
                    onClick={() => sesionEnCurso?.abrir(plan.weeks[weekIdx].days[di], `w${weekIdx}_d${di}`)}
                    className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all ${
                      isComplete ? 'bg-ok/10 text-ok border border-ok/30' :
                      pct > 0 ? 'bg-accent text-white' : 'bg-ink text-white'
                    }`}>
                    <Play className="w-3.5 h-3.5" />
                    {isComplete ? 'Repetir' : pct > 0 ? 'Continuar' : 'Empezar'}
                  </button>}
                  <button onClick={() => setOpenDays(p => ({ ...p, [dayKey]: !p[dayKey] }))} className="p-1.5 text-muted"
                    aria-label={`Ver ejercicios de ${day.title}`} aria-expanded={!!isOpen}>
                    {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {pct > 0 && (
                <div className="px-4 pb-3 -mt-1">
                  <div className="h-1.5 bg-bg-alt rounded-full overflow-hidden">
                    <div className="h-full bg-ok rounded-full transition-all" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              )}

              {isOpen && (
                <div className="border-t border-border">

                  {/* CALENTAMIENTO */}
                  {(warmup || (warmupExercises && warmupExercises.length > 0)) && (
                    <div className="bg-accent/5 border-b border-accent/20 px-4 py-3 space-y-2">
                      <div className="flex items-center gap-2">
                        <Flame className="w-3.5 h-3.5 text-accent flex-shrink-0" />
                        <p className="text-xs font-bold text-accent uppercase tracking-wider">Calentamiento</p>
                      </div>

                      {/* Ejercicios de calentamiento si los hay */}
                      {warmupExercises && warmupExercises.length > 0 && (
                        <div className="space-y-1.5">
                          {warmupExercises.map((ex: any, ei: number) => {
                            const ytId = ex.videoUrl ? getYTId(ex.videoUrl) : null
                            return (
                              <div key={ei} className="flex items-center gap-2.5 bg-white/70 rounded-xl px-3 py-2.5 border border-accent/20">
                                <div className="w-5 h-5 rounded-full bg-accent/10 flex items-center justify-center text-[11px] font-bold text-accent flex-shrink-0">
                                  {ei + 1}
                                </div>
                                <div className="flex-1 min-w-0">
                                  <p className="text-sm font-medium text-gray-800 truncate">{ex.name}</p>
                                  {ex.sets && <p className="text-xs text-muted">{resumenSeries(ex)}{ex.weight ? ` · ${ex.weight}` : ''}</p>}
                                  {ex.comment && <p className="text-xs text-gray-400 italic mt-0.5">"{ex.comment}"</p>}
                                </div>
                                {ytId && (
                                  <button onClick={() => setVideoUrl(ex.videoUrl)}
                                    className="w-12 h-8 rounded-lg overflow-hidden flex-shrink-0 border border-accent/30 active:scale-95 transition-transform">
                                    <img src={`https://img.youtube.com/vi/${ytId}/default.jpg`} className="w-full h-full object-cover" alt="" />
                                  </button>
                                )}
                              </div>
                            )
                          })}
                        </div>
                      )}

                      {/* Texto libre de calentamiento */}
                      {warmup && (
                        <div className="text-xs text-accent leading-relaxed whitespace-pre-line bg-white/50 rounded-xl px-3 py-2 border border-accent/20">
                          {warmup}
                        </div>
                      )}
                    </div>
                  )}

                  {/* EJERCICIOS */}
                  <div className="divide-y divide-border">
                    {day.exercises.map((ex, ri) => {
                      const log = logs[`ex_${dayKey}_r${ri}`]
                      const ytId = ex.videoUrl ? getYTId(ex.videoUrl) : null
                      const seriesTypeId = ex.seriesType || 'normal'
                      const seriesMeta = allSeriesTypes.find(s => s.id === seriesTypeId)
                      const showSeriesType = seriesTypeId !== 'normal' && seriesMeta

                      // Peso numérico para calculadora
                      const weightNum = parseFloat(ex.weight || '0') || null

                      return (
                        <div key={ri} className={`px-4 py-3 ${log?.done ? 'opacity-60' : ''}`}>
                          <div className="flex items-start gap-3">
                            <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold flex-shrink-0 mt-0.5 ${
                              log?.done ? 'bg-ok text-white' : 'bg-bg border border-border text-muted'
                            }`}>
                              {log?.done ? '✓' : ri + 1}
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <p className="text-sm font-medium">{ex.name}</p>
                                {ex.isMain && <span className="text-[11px] font-bold text-accent uppercase tracking-wider bg-accent/10 px-1.5 py-0.5 rounded-full">Principal</span>}
                                {/* Badge tipo serie con botón ℹ️ */}
                                {showSeriesType && (
                                  <button
                                    onClick={() => setSeriesInfoModal(seriesMeta!)}
                                    className="flex items-center gap-1 px-2 py-0.5 bg-bg border border-border rounded-full text-[11px] font-semibold text-muted hover:border-accent hover:text-accent transition-colors active:scale-95">
                                    <span>{seriesMeta!.emoji}</span>
                                    <span>{seriesMeta!.label}</span>
                                    <Info className="w-2.5 h-2.5" />
                                  </button>
                                )}
                              </div>

                              {/* Series y peso con botón calculadora */}
                              <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                                <p className="text-xs text-muted">{resumenSeries(ex)}</p>
                                {ex.weight && (
                                  <button
                                    onClick={() => setCalcWeight(weightNum || 0)}
                                    className="flex items-center gap-1 text-xs text-accent font-semibold hover:underline active:scale-95 transition-transform">
                                    <span>{ex.weight}</span>
                                    <Calculator className="w-3 h-3" />
                                  </button>
                                )}
                              </div>

                              {/* Comentario del entrenador */}
                              {ex.comment && (
                                <p className="text-xs text-muted italic mt-1 leading-relaxed">"{ex.comment}"</p>
                              )}

                              {/* Sets completados */}
                              {log?.sets && Object.keys(log.sets).length > 0 && (
                                <div className="flex gap-1.5 mt-1.5 flex-wrap">
                                  {Object.values(log.sets).map((s, si) => (
                                    <span key={si} className="text-[11px] bg-ok/10 text-ok px-1.5 py-0.5 rounded font-medium">{s.weight}×{s.reps}</span>
                                  ))}
                                </div>
                              )}
                            </div>

                            {/* Miniatura video */}
                            {ytId && (
                              <button onClick={() => setVideoUrl(ex.videoUrl!)}
                                className="w-12 h-8 rounded-lg overflow-hidden flex-shrink-0 border border-border active:scale-95 transition-transform">
                                <img src={`https://img.youtube.com/vi/${ytId}/default.jpg`} className="w-full h-full object-cover" alt="" />
                              </button>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                  {(day.cooldownExercises?.length || 0) > 0 && <div className="p-4 border-t border-border"><VueltaCalma ejercicios={day.cooldownExercises} /></div>}
                </div>
              )}
            </div>
          )
        })}
      </div>
      </>
      )}
    </div>
  )
}
