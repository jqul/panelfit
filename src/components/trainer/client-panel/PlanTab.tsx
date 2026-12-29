import type { AbrirPlegable } from '../../../lib/anadirFicha'
import { nombreParaMensaje } from '../../../lib/hoyResumen'
import { useState, useEffect, lazy, Suspense } from 'react'
import { ProgresionPlan } from './ProgresionPlan'
import { X, Check, ChevronDown } from 'lucide-react'
import { ClientData, TrainingPlan, LibraryExercise, TrainingLogs, TrainingTemplate } from '../../../types'
import { TrainingPlanEditor } from '../TrainingPlanEditor'
import { toast } from '../../shared/Toast'
import { Modal } from '../../shared/Modal'
import { localDateKey } from '../../../lib/dates'
import { saveHistoryCopy } from '../../../lib/planSnapshot'
import { programToPlanWeeks, workoutTemplateIds } from '../../../lib/programPlan'
import { loadProgramTemplates } from '../../../lib/programTemplates'
import { DEMO_TRAINER_ID } from '../../../lib/demoIds'
import { FechaInicioCampo } from '../FechaInicioCampo'
import { SiguientePlan } from './SiguientePlan'
import { RevisionBloque } from './RevisionBloque'
import { MarcasPlan } from './MarcasPlan'
import { SemanasVisiblesPlan } from './SemanasVisiblesPlan'
import { TecnicaClientePlan } from './TecnicaClientePlan'
import { MancuernasPlan } from './MancuernasPlan'
import { CompeticionPlan } from './CompeticionPlan'
import { tareasDePrograma } from '../../../lib/tareasPrograma'
import { sincronizarTareasPrograma } from '../../../lib/sincronizarTareasPrograma'

// El calendario del plan solo se descarga al abrirlo.
const PlanCalendario = lazy(() => import('./PlanCalendario').then(m => ({ default: m.PlanCalendario })))

interface ProgramTask { id: string; type: string; title: string; data?: Record<string, any> }
interface ProgramDay { tasks: ProgramTask[] }
interface ProgramWeek { label: string; days: ProgramDay[] }
interface Program { id: string; name: string; tipo: string; label_ids?: string[]; weeks: ProgramWeek[] }
interface Label { id: string; name: string; emoji: string; color: string }

export function PlanTab({ client, plan, programs, labels, onPlanChange, onImportFromClient, library, logs, otherClients, trainerId, borradorActivo, templates, abrir }: {
  abrir?: AbrirPlegable | null
  client: ClientData
  plan: TrainingPlan
  programs: Program[]
  labels: Label[]
  onPlanChange: (p: TrainingPlan) => void
  onImportFromClient: (id: string) => Promise<TrainingPlan | null>
  library: LibraryExercise[]
  logs: TrainingLogs
  otherClients: ClientData[]
  trainerId: string
  borradorActivo: boolean
  templates: TrainingTemplate[]
}) {
  const [showProgramSelector, setShowProgramSelector] = useState(false)
  const [fechaPrograma, setFechaPrograma] = useState(localDateKey())
  const [filterTipo, setFilterTipo] = useState<string | null>(null)
  const [filterLabel, setFilterLabel] = useState<string | null>(null)
  const [assigning, setAssigning] = useState(false)
  const [vista, setVista] = useState<'semanas' | 'calendario'>('semanas')
  // Los ajustes del plan van plegados por defecto y se recuerda lo que prefiera el entrenador en este navegador
  const [ajustesAbiertos, setAjustesAbiertos] = useState(() => { try { return localStorage.getItem('pf_plan_ajustes') === '1' } catch { return false } })
  // «Añadir → Programa» (cabecera de la ficha) pide ver los ajustes aunque estén plegados
  useEffect(() => { if (abrir?.id === 'ajustes-plan') setAjustesAbiertos(true) }, [abrir])
  const alternarAjustes = () => setAjustesAbiertos(a => {
    try { localStorage.setItem('pf_plan_ajustes', a ? '0' : '1') } catch { /* sin almacenamiento: no se recuerda */ }
    return !a
  })

  // Etiquetas del cliente
  const clientLabelIds: string[] = client.label_ids || []
  const clientLabels = labels.filter(l => clientLabelIds.includes(l.id))

  // Tipos únicos de programas
  const tiposDisponibles = [...new Set(programs.map(p => p.tipo))]

  // Programas filtrados — por defecto muestra los que coinciden con etiquetas del cliente
  const filteredPrograms = programs.filter(p => {
    if (filterLabel && !p.label_ids?.includes(filterLabel)) return false
    if (filterTipo && p.tipo !== filterTipo) return false
    return true
  })

  // Programas sugeridos (coinciden con etiquetas del cliente)
  const suggestedPrograms = programs.filter(p =>
    p.label_ids?.some(id => clientLabelIds.includes(id))
  )

  const assignProgram = async (prog: Program) => {
    setAssigning(true)
    // Convertir programa a TrainingPlan copiando los ejercicios de los workouts que usa. Sin poder
    // leerlos se asignaría un plan de días vacíos, así que en ese caso no se toca nada.
    const templates = trainerId === DEMO_TRAINER_ID ? {} : await loadProgramTemplates(trainerId, workoutTemplateIds(prog.weeks))
    if (templates === null) {
      setAssigning(false)
      toast('No se pudieron leer los workouts del programa: no se ha asignado nada', 'warn')
      return
    }
    const { weeks, missing } = programToPlanWeeks(prog.weeks, templates)

    const newPlan: TrainingPlan = {
      ...plan,
      type: prog.tipo,
      weeks,
      programId: prog.id,
      programName: prog.name,
      fechaInicio: fechaPrograma,
      fechasSesion: undefined, // las sesiones movidas eran del plan anterior
    }

    // Con el plan vivo (sin borrador) el cambio llega al cliente en cuanto se autoguarda: antes se deja
    // copia en el historial. Con borrador solo se toca el borrador y basta con poder deshacer.
    const previous = plan
    if (!borradorActivo && trainerId !== DEMO_TRAINER_ID) await saveHistoryCopy(client.id, { P: previous }, prog.name)

    onPlanChange(newPlan)
    // Cardio, vídeos, documentos… del programa, como tareas con fecha (las del programa anterior por venir, fuera)
    const deshacerTareas = trainerId === DEMO_TRAINER_ID ? null
      : await sincronizarTareasPrograma([{ clientId: client.id, tareas: tareasDePrograma(prog.weeks, fechaPrograma, prog.id) }])
    setShowProgramSelector(false)
    setAssigning(false)
    if (missing.length) toast(`${missing.length === 1 ? 'Un workout del programa ya no existe' : `${missing.length} workouts del programa ya no existen`} (${missing.join(', ')}): esos días quedan sin ejercicios`, 'warn')
    toast(`Programa "${prog.name}" asignado ✓`, 'ok', {
      label: 'Deshacer',
      onClick: async () => { await deshacerTareas?.(); onPlanChange(previous); toast('Plan anterior restaurado ✓', 'ok') },
    })
  }

  // Quitar el programa: el cliente sigue con el plan que tiene (semanas, ejercicios y registros intactos) pero deja de
  // seguir un programa. Se quitan sus tareas de programa por venir y sin hacer; las hechas o pasadas son historial.
  const quitarPrograma = async () => {
    const previous = plan
    const nombre = plan.programName || 'programa'
    if (!borradorActivo && trainerId !== DEMO_TRAINER_ID) await saveHistoryCopy(client.id, { P: previous }, `Antes de quitar ${nombre}`)
    onPlanChange({ ...plan, programId: undefined, programName: undefined })
    const deshacerTareas = trainerId === DEMO_TRAINER_ID ? null
      : await sincronizarTareasPrograma([{ clientId: client.id, tareas: [] }])
    toast(`Programa "${nombre}" quitado: el plan y lo ya hecho se conservan`, 'ok', {
      label: 'Deshacer',
      onClick: async () => { await deshacerTareas?.(); onPlanChange(previous); toast('Programa restaurado ✓', 'ok') },
    })
  }

  // Bloque terminando/terminado — calculado en local a partir de inicio + nº semanas
  const blockEnd = (() => {
    if (!plan.fechaInicio || !plan.weeks?.length) return null
    const start = new Date(plan.fechaInicio + 'T00:00:00')
    const end = new Date(start); end.setDate(start.getDate() + plan.weeks.length * 7)
    const today = new Date(); today.setHours(0, 0, 0, 0)
    const daysLeft = Math.round((end.getTime() - today.getTime()) / 86400000)
    return { end, daysLeft }
  })()
  const showRenewBanner = !!blockEnd && blockEnd.daysLeft <= 5

  const generateNextBlock = () => {
    const weeks = JSON.parse(JSON.stringify(plan.weeks)) as typeof plan.weeks
    weeks.forEach((w, i) => { w.isCurrent = i === 0 })
    const newPlan: TrainingPlan = { ...plan, weeks, fechaInicio: localDateKey() }
    onPlanChange(newPlan)
    toast('Nuevo bloque generado — mismos ejercicios, ajusta cargas si hace falta', 'ok')
  }

  return (
    <div className="flex-1 overflow-hidden flex flex-col min-h-0">
      {/* Banner bloque terminando/terminado — generar el siguiente */}
      {showRenewBanner && blockEnd && (
        <div className="flex-shrink-0 mb-3 flex items-center gap-3 px-4 py-3 bg-warn/5 border border-warn/20 rounded-2xl">
          <div className="flex-1 min-w-0">
            <p className="text-xs font-bold text-warn uppercase tracking-wider">{blockEnd.daysLeft < 0 ? 'Bloque terminado' : 'Bloque terminando'}</p>
            <p className="text-sm text-ink">
              {blockEnd.daysLeft < 0 ? 'Terminó el' : 'Termina el'} {blockEnd.end.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })} — genera el siguiente con la misma estructura
            </p>
          </div>
          <button onClick={generateNextBlock}
            className="flex-shrink-0 px-3 py-2 bg-warn text-white rounded-xl text-xs font-bold hover:opacity-90 transition-opacity">
            Generar siguiente bloque
          </button>
        </div>
      )}

      {/* El plan va primero. Programa, revisión del bloque, siguiente plan, progresión, marcas y competición se despliegan desde
          esta barra, que resume su estado en una línea: antes eran siete tarjetas apiladas encima de la rutina. */}
      <div className="flex-shrink-0 mb-3 flex flex-wrap items-center gap-2">
        <button type="button" onClick={alternarAjustes} aria-expanded={ajustesAbiertos} aria-controls="ajustes-plan"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-card border border-border rounded-xl text-sm font-semibold hover:border-accent transition-colors">
          <ChevronDown className={`w-4 h-4 transition-transform ${ajustesAbiertos ? 'rotate-180' : ''}`} aria-hidden /> Ajustes del plan
        </button>
        <span className="text-xs text-muted">{plan.programName ? `Programa: ${plan.programName}` : 'Sin programa asignado'}</span>
        {plan.progresion?.defecto && <span className="text-xs text-muted">· Progresión automática</span>}
        {plan.competicion && <span className="text-xs text-muted">· Competición</span>}
      </div>
      {ajustesAbiertos && (
      <div id="ajustes-plan" className="flex-shrink-0 mb-3 max-h-[55vh] overflow-y-auto">
      {/* Banner programa asignado + botón cambiar */}
      <div className="flex-shrink-0 mb-3">
        {plan.programName ? (
          <div className="flex items-center gap-3 px-4 py-3 bg-ok/5 border border-ok/20 rounded-2xl">
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold text-ok uppercase tracking-wider">Programa asignado</p>
              <p className="text-sm font-semibold text-ink truncate">{plan.programName}</p>
              <p className="text-xs text-muted">Tipo: {plan.type} · Inicio: {plan.fechaInicio || '—'}</p>
            </div>
            <button onClick={quitarPrograma}
              className="flex-shrink-0 px-3 py-1.5 border border-border rounded-xl text-xs font-semibold text-muted hover:border-warn hover:text-warn transition-colors">
              Quitar
            </button>
            <button onClick={() => setShowProgramSelector(true)}
              className="flex-shrink-0 px-3 py-1.5 border border-border rounded-xl text-xs font-semibold text-muted hover:border-accent hover:text-accent transition-colors">
              Cambiar
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-3 px-4 py-3 bg-accent/5 border border-accent/20 rounded-2xl">
            <div className="flex-1">
              <p className="text-sm font-semibold">Sin programa asignado</p>
              {clientLabels.length > 0 && suggestedPrograms.length > 0 && (
                <p className="text-xs text-muted mt-0.5">
                  Hay {suggestedPrograms.length} programa{suggestedPrograms.length > 1 ? 's' : ''} sugerido{suggestedPrograms.length > 1 ? 's' : ''} para {clientLabels.map(l => l.name).join(', ')}
                </p>
              )}
            </div>
            <button onClick={() => setShowProgramSelector(true)}
              className="flex-shrink-0 px-3 py-2 bg-ink text-white rounded-xl text-xs font-bold hover:opacity-90 transition-opacity">
              Asignar programa
            </button>
          </div>
        )}
      </div>

      <RevisionBloque plan={plan} logs={logs} nombre={nombreParaMensaje(client)} />
      <SiguientePlan nombre={nombreParaMensaje(client)} telefono={client.phone} haEntrenado={Object.values(logs || {}).some(l => l?.done)} clientId={client.id} trainerId={trainerId} plan={plan} templates={templates} borradorActivo={borradorActivo} />
      <MancuernasPlan plan={plan} onPlanChange={onPlanChange} />
      <SemanasVisiblesPlan plan={plan} onPlanChange={onPlanChange} />
      <TecnicaClientePlan plan={plan} onPlanChange={onPlanChange} />
      <MarcasPlan plan={plan} logs={logs} onPlanChange={onPlanChange} />
      <ProgresionPlan plan={plan} logs={logs} onPlanChange={onPlanChange} />
      <CompeticionPlan plan={plan} logs={logs} client={client} onPlanChange={onPlanChange} />
      </div>
      )}

      {/* Modal selector de programa */}
      {showProgramSelector && (
        <Modal open plain onClose={() => setShowProgramSelector(false)} ariaLabel="Asignar programa" maxWidth="max-w-2xl">
            <div className="px-6 py-5 border-b border-border flex-shrink-0">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-serif font-bold text-xl">Asignar programa</h3>
                  <p className="text-sm text-muted mt-0.5">{client.name} {client.surname}</p>
                </div>
                <button onClick={() => setShowProgramSelector(false)} aria-label="Cerrar" className="p-2 rounded-xl hover:bg-bg-alt text-muted">
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="mt-3"><FechaInicioCampo value={fechaPrograma} onChange={setFechaPrograma} /></div>

              {/* Filtros */}
              <div className="mt-4 space-y-2">
                {/* Etiquetas del cliente — filtro rápido */}
                {clientLabels.length > 0 && (
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs text-muted font-semibold">Etiquetas del cliente:</span>
                    {clientLabels.map(label => (
                      <button key={label.id}
                        onClick={() => setFilterLabel(filterLabel === label.id ? null : label.id)}
                        className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold border transition-all ${filterLabel === label.id ? 'opacity-100' : 'opacity-60 hover:opacity-100'}`}
                        style={{ backgroundColor: filterLabel === label.id ? label.color + '18' : 'transparent', borderColor: label.color + '60', color: label.color }}>
                        {label.emoji} {label.name}
                        {filterLabel === label.id && <Check className="w-2.5 h-2.5 ml-0.5" />}
                      </button>
                    ))}
                  </div>
                )}
                {/* Filtro por tipo */}
                {tiposDisponibles.length > 1 && (
                  <div className="flex gap-1.5 flex-wrap">
                    <button onClick={() => setFilterTipo(null)}
                      className={`px-2.5 py-1 rounded-full text-xs font-semibold border transition-all ${!filterTipo ? 'bg-ink text-white border-ink' : 'border-border text-muted hover:border-accent'}`}>
                      Todos
                    </button>
                    {tiposDisponibles.map(tipo => (
                      <button key={tipo} onClick={() => setFilterTipo(filterTipo === tipo ? null : tipo)}
                        className={`px-2.5 py-1 rounded-full text-xs font-semibold border transition-all ${filterTipo === tipo ? 'bg-accent text-white border-accent' : 'border-border text-muted hover:border-accent'}`}>
                        {tipo}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Lista de programas */}
            <div className="flex-1 overflow-y-auto p-4 space-y-2">
              {filteredPrograms.length === 0 ? (
                <div className="text-center py-10 text-muted">
                  <p className="text-sm">Sin programas con este filtro</p>
                </div>
              ) : (
                filteredPrograms.map(prog => {
                  const progLabels = labels.filter(l => prog.label_ids?.includes(l.id))
                  const totalTasks = (prog.weeks || []).reduce((a, w) =>
                    a + (w.days || []).reduce((b, d) => b + (d.tasks?.length || 0), 0), 0)
                  const isSuggested = prog.label_ids?.some(id => clientLabelIds.includes(id))

                  return (
                    <div key={prog.id}
                      className={`flex items-center gap-4 px-4 py-3.5 rounded-2xl border cursor-pointer hover:border-accent/40 transition-all ${isSuggested ? 'bg-ok/3 border-ok/20' : 'bg-bg border-border'}`}
                      onClick={() => assignProgram(prog)}>
                      {/* Preview mini calendario */}
                      <div className="grid grid-cols-7 gap-0.5 flex-shrink-0 w-20">
                        {(prog.weeks?.[0]?.days || Array(7).fill({ tasks: [] })).map((d, i) => (
                          <div key={i} className={`h-4 rounded-sm ${(d.tasks?.length || 0) > 0 ? 'bg-accent/40' : 'bg-bg-alt'}`} />
                        ))}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="font-semibold text-sm truncate">{prog.name}</p>
                          {isSuggested && <span className="text-[11px] bg-ok/10 text-ok px-1.5 py-0.5 rounded-full font-bold flex-shrink-0">✓ Sugerido</span>}
                        </div>
                        <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                          <span className="text-[11px] bg-accent/10 text-accent px-1.5 py-0.5 rounded-full font-semibold">{prog.tipo}</span>
                          <span className="text-[11px] text-muted">{(prog.weeks || []).length} sem · {totalTasks} tareas</span>
                          {progLabels.map(l => (
                            <span key={l.id} className="text-[11px] px-1.5 py-0.5 rounded-full font-semibold border"
                              style={{ backgroundColor: l.color + '15', borderColor: l.color + '40', color: l.color }}>
                              {l.emoji} {l.name}
                            </span>
                          ))}
                        </div>
                      </div>
                      <button className="flex-shrink-0 px-3 py-1.5 bg-ink text-white rounded-xl text-xs font-bold hover:opacity-90 transition-opacity"
                        disabled={assigning}>
                        {assigning ? '...' : 'Asignar'}
                      </button>
                    </div>
                  )
                })
              )}
            </div>
          </Modal>
      )}

      {/* Semanas (el editor) o Calendario (cada sesión en su fecha, y moverlas) */}
      {plan.weeks?.length > 0 && (
        <div className="flex-shrink-0 mb-3 grid grid-cols-2 gap-1 p-1 bg-bg-alt rounded-xl w-full sm:w-72" role="tablist" aria-label="Vista del plan">
          {([{ id: 'semanas', label: 'Semanas' }, { id: 'calendario', label: 'Calendario' }] as const).map(v => (
            <button key={v.id} role="tab" aria-selected={vista === v.id} onClick={() => setVista(v.id)}
              className={`py-1.5 rounded-lg text-sm font-semibold transition-all ${vista === v.id ? 'bg-card text-ink shadow-sm' : 'text-muted hover:text-ink'}`}>
              {v.label}
            </button>
          ))}
        </div>
      )}

      {vista === 'calendario' && plan.weeks?.length > 0 ? (
        <div className="flex-1 overflow-y-auto min-h-0">
          <Suspense fallback={<p className="py-6 text-sm text-muted">Cargando calendario…</p>}>
            <PlanCalendario plan={plan} logs={logs} clientId={client.id} onPlanChange={onPlanChange} />
          </Suspense>
        </div>
      ) : (
      <div className="flex-1 overflow-hidden min-h-0">
        <TrainingPlanEditor plan={plan} onChange={onPlanChange}
          allClients={otherClients} library={library}
          onImportFromClient={onImportFromClient} logs={logs}
          clientName={`${client.name} ${client.surname}`}
          trainerId={trainerId} />
      </div>
      )}
    </div>
  )
}
