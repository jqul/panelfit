import { useState, useEffect } from 'react'
import { Plus, Trash2, ChevronDown, ChevronUp, Copy, Video, Star, GripVertical, Timer, Info, Pencil, BatteryLow, Layers, Dumbbell, Flame, Link2, Gauge, Target } from 'lucide-react'
import { normalizeRirTarget, RIR_PRESETS } from '../../lib/rirTarget'
import { useCustomPeriodizationBlocks, PeriodizationBlock } from '../../lib/periodizationBlocks'
import { MiniaturaPlan } from './exercises/MiniaturaBiblioteca'
import { BlockManager } from './training-plan-editor/BlockManager'
import { gruposDeSemanas, grupoDeSemana } from '../../lib/gruposSemanas'
import { OBJETIVOS_BLOQUE, objetivoPorNombre, type ObjetivoBloque } from '../../lib/mesociclo'
import { WendlerModal } from './training-plan-editor/WendlerModal'
import { ConditioningModal } from './training-plan-editor/ConditioningModal'
import { Modal } from '../shared/Modal'
import { ActionMenu } from '../shared/ActionMenu'
import { ExercisePicker } from './ExercisePicker'
import { TrainingPlan, WeekPlan, DayPlan, Exercise, LibraryExercise, TrainingLogs, RunSpec } from '../../types'
import { RunEditor } from './training-plan-editor/RunEditor'
import { PlanBEditor } from './training-plan-editor/PlanBEditor'
import { BackoffEditor } from './training-plan-editor/BackoffEditor'
import { ProgresionRegla, resumenRegla } from './training-plan-editor/ProgresionRegla'
import { admiteProgresion, conRegla, objetivoDe, textoObjetivo } from '../../lib/progresionAuto'
import { localDateKey } from '../../lib/dates'
import { LibreEditor } from './training-plan-editor/LibreEditor'
import { nuevaSesionLibre } from '../../lib/sesionLibre'
import { conPlanB } from '../../lib/sustitucionPlan'
import { runDefaultName, runLabel } from '../../lib/run'
import { TRAINING_TYPES } from '../../lib/constants'
import { toast } from '../shared/Toast'
import { getYTId, parseNumSets } from './training-plan-editor/utils'
import { getMuscleGroup, useLibraryMuscleMap, GROUP_COLORS, getVolumeStatus } from './progreso-tab/helpers'
import { usePainWarning } from '../../lib/painWarning'
import { fmtRest, REST_PRESETS, RestPopup } from './training-plan-editor/RestPopup'
import { DEFAULT_SERIES_TYPES, useSeriesTypes, SeriesTypesManager, SeriesInfoModal } from './training-plan-editor/seriesTypes'
import { contribucionesDe, sumarSeries, redondear, type VolumenGrupo } from '../../lib/contribucionMuscular'
import { useContribuciones } from '../../hooks/useContribuciones'
import { PAPELES, papelDe, clasificarLevantamiento, etiquetaPapel, type PapelEjercicio } from '../../lib/papelEjercicio'
import { WarmupSection } from './training-plan-editor/WarmupSection'
import { DayTestsSection } from './training-plan-editor/DayTestsSection'
import { ExerciseAnalyticsPanel } from './training-plan-editor/ExerciseAnalyticsPanel'
import { useTestCatalog } from '../../lib/testCatalog'
import { getEffectiveWeekIdx } from '../../lib/planWeek'
import { estimarMinutos } from '../../lib/duracionSesion'
import { useMediaQuery } from '../../lib/useMediaQuery'
import { esConMancuernas } from '../../lib/pesoMancuerna'

export { getYTId } from './training-plan-editor/utils'
export type { SeriesTypeDef } from './training-plan-editor/seriesTypes'
export { DEFAULT_SERIES_TYPES } from './training-plan-editor/seriesTypes'

interface Props {
  plan: TrainingPlan
  onChange: (plan: TrainingPlan) => void
  allClients?: { id: string; name: string; surname: string }[]
  onImportFromClient?: (clientId: string) => Promise<TrainingPlan | null>
  library?: LibraryExercise[]
  logs?: TrainingLogs
  clientName?: string
  trainerId?: string
}

// Tempo = excéntrica-pausa abajo-concéntrica-pausa arriba, en segundos.
// "X" en vez de un número = fase explosiva (máxima velocidad intencionada,
// no un tiempo fijo) — estándar en fuerza-potencia y pliometría.
const TEMPO_PRESETS = ['3-1-1-0', '4-2-1-0', '2-0-2-0', '3-0-X-0', '2-1-X-0']

const emptyDay = (n: number): DayPlan => ({ title: `DÍA ${n}`, focus: '', exercises: [], warmupExercises: [] })
const emptyWeek = (n: number): WeekPlan => ({ label: `Semana ${n}`, rpe: '@7', isCurrent: false, days: [] })

interface SelectedEx { wi: number; di: number; ri: number }

export function TrainingPlanEditor({
  plan, onChange, allClients = [], onImportFromClient,
  library = [], logs = {}, clientName = '', trainerId
}: Props) {
  // Semana en la que está de verdad el cliente (por calendario, igual que en su
  // app) — el editor abre ahí en vez de siempre en la 1. En una plantilla no
  // hay cliente ni "semana actual", así que ahí se abre en la primera.
  const isTemplate = plan.clientId === 'template'
  const realWeekIdx = isTemplate ? -1 : getEffectiveWeekIdx(plan, logs)
  // En pantallas estrechas el análisis del ejercicio no cabe como columna (dejaba el editor en
  // ~190 px y tapaba las filas): se abre como panel lateral.
  const wide = useMediaQuery('(min-width: 768px)')
  const [activeWeek, setActiveWeek] = useState(() => Math.max(0, realWeekIdx))
  // Tramos de semanas desplegados (solo si el plan es largo): por defecto, el de la semana abierta.
  const [gruposAbiertos, setGruposAbiertos] = useState<Record<number, boolean>>({})
  const [openDays, setOpenDays] = useState<Record<number, boolean>>({ 0: true })
  const [pickerFor, setPickerFor] = useState<{ dayIdx: number } | null>(null)
  const [showImport, setShowImport] = useState(false)
  const [importing, setImporting] = useState(false)
  const [selectedEx, setSelectedEx] = useState<SelectedEx | null>(null)
  const [restPopup, setRestPopup] = useState<{ wi: number; di: number; ri: number; field: 'restSets' | 'restAfter' } | null>(null)
  const [confirmDeleteWeek, setConfirmDeleteWeek] = useState<number | null>(null)
  const [showSeriesInfo, setShowSeriesInfo] = useState(false)
  const [showSeriesManager, setShowSeriesManager] = useState(false)
  const [openWarmup, setOpenWarmup] = useState<Record<number, boolean>>({})
  const [openCooldown, setOpenCooldown] = useState<Record<number, boolean>>({})
  const [showBlockPicker, setShowBlockPicker] = useState(false)
  const [showBlockManager, setShowBlockManager] = useState(false)
  const [dragEx, setDragEx] = useState<{ di: number; ri: number } | null>(null)
  const [dragDay, setDragDay] = useState<number | null>(null)
  const [showWendler, setShowWendler] = useState(false)
  const [showConditioning, setShowConditioning] = useState(false)
  const { blocks: periodizationBlocks, saveBlocks: savePeriodizationBlocks } = useCustomPeriodizationBlocks(trainerId)

  const { types: seriesTypes, saveTypes } = useSeriesTypes(trainerId)
  const { tests: testCatalog } = useTestCatalog(trainerId)

  const weeks = plan.weeks || []
  const currentWeek = weeks[activeWeek]
  const grupos = gruposDeSemanas(weeks.length)
  const grupoActivo = grupoDeSemana(activeWeek)
  // Al ir a una semana (añadirla, copiarla, borrarla) su tramo se despliega solo.
  useEffect(() => { setGruposAbiertos(p => (p[grupoActivo] ? p : { ...p, [grupoActivo]: true })) }, [grupoActivo])
  const botonSemana = (w: WeekPlan, wi: number) => (
    <button key={wi} onClick={() => setActiveWeek(wi)}
      className={`relative px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${
        activeWeek === wi ? 'bg-ink text-white shadow-sm' : 'bg-card border border-border text-muted hover:border-accent hover:text-ink'
      }`}>
      {w.label}
      {w.isDeload && <BatteryLow className="inline w-3 h-3 ml-1 -mt-0.5 text-warn" />}
      {(isTemplate ? w.isCurrent : wi === realWeekIdx) && (
        <span title={isTemplate ? 'Semana actual' : 'Semana en la que está el cliente ahora'}
          className="absolute -top-0.5 -right-0.5 w-2 h-2 bg-ok rounded-full border-2 border-bg" />
      )}
    </button>
  )

  // Series semanales por grupo muscular — se recalcula solo con lo que hay en
  // la semana activa, para detectar de un vistazo grupos con poco o demasiado volumen.
  const libraryMap = useLibraryMuscleMap(library)
  // Molestia articular activa (últimos 7 días) del cliente — para avisar al
  // añadir un ejercicio que carga esa misma zona.
  const getPainWarning = usePainWarning(plan.clientId, libraryMap)
  // Contribuciones musculares que el entrenador ajustó (lib/contribucionMuscular): el grupo principal cuenta entero (directas)
  // y los que ayudan, una fracción estimada (indirectas)
  const { propias: contribPropias } = useContribuciones(trainerId)
  const esN = (x: number) => redondear(x).toLocaleString('es-ES')
  const weeklyVolumeByGroup = (() => {
    const tally: Record<string, VolumenGrupo> = {}
    currentWeek?.days.forEach(day => {
      day.exercises.forEach(ex => {
        if (ex.kind === 'run') return
        const group = getMuscleGroup(ex.name, libraryMap)
        sumarSeries(tally, contribucionesDe(ex.name, group, contribPropias), parseNumSets(ex.sets))
      })
    })
    return Object.entries(tally)
      .filter(([, v]) => v.directas + v.indirectas > 0)
      .sort((a, b) => (b[1].directas + b[1].indirectas) - (a[1].directas + a[1].indirectas))
  })()

  const updatePlan = (updates: Partial<TrainingPlan>) => onChange({ ...plan, ...updates })
  const updateWeek = (wi: number, u: Partial<WeekPlan>) => {
    const w = [...weeks]; w[wi] = { ...w[wi], ...u }; updatePlan({ weeks: w })
  }
  const updateDay = (wi: number, di: number, u: Partial<DayPlan>) => {
    const w = [...weeks]; const days = [...w[wi].days]; days[di] = { ...days[di], ...u }
    w[wi] = { ...w[wi], days }; updatePlan({ weeks: w })
  }
  const updateExercise = (wi: number, di: number, ri: number, u: Partial<Exercise>) => {
    const w = [...weeks]; const days = [...w[wi].days]; const exs = [...days[di].exercises]
    exs[ri] = { ...exs[ri], ...u }; days[di] = { ...days[di], exercises: exs }
    w[wi] = { ...w[wi], days }; updatePlan({ weeks: w })
    if (selectedEx?.wi === wi && selectedEx?.di === di && selectedEx?.ri === ri)
      setSelectedEx({ wi, di, ri })
  }

  const addWeek = () => { updatePlan({ weeks: [...weeks, emptyWeek(weeks.length + 1)] }); setActiveWeek(weeks.length) }
  const applyBlock = (block: PeriodizationBlock) => {
    if (!currentWeek) return
    const baseLabel = currentWeek.label.replace(/\s*\(bloque.*\)$/i, '')
    // Las semanas recuerdan su bloque y su objetivo: el cliente ve «Bloque de fuerza · semana 2 de 4» (lib/mesociclo)
    const objetivo = block.objetivo ?? objetivoPorNombre(block.label)
    const newWeeks: WeekPlan[] = block.steps.map((step, i) => ({
      ...JSON.parse(JSON.stringify(currentWeek)),
      label: `${baseLabel} (bloque ${i + 1}/${block.steps.length})`,
      rpe: step.rpe,
      isDeload: step.isDeload,
      isCurrent: false,
      bloque: block.label,
      ...(objetivo ? { objetivo } : {}),
    }))
    updatePlan({ weeks: [...weeks, ...newWeeks] })
    setActiveWeek(weeks.length)
    setShowBlockPicker(false)
    toast(`${block.label} aplicado: ${newWeeks.length} semanas creadas ✓`, 'ok')
  }
  const applyWendlerCycle = (newWeeks: WeekPlan[]) => {
    updatePlan({ weeks: [...weeks, ...newWeeks] })
    setActiveWeek(weeks.length)
    setShowWendler(false)
    toast(`Ciclo 5/3/1 creado: ${newWeeks.length} semanas ✓`, 'ok')
  }
  const applyConditioningDay = (day: DayPlan) => {
    if (!currentWeek) return
    const days = [...currentWeek.days, day]
    updateWeek(activeWeek, { days })
    setOpenDays(p => ({ ...p, [days.length - 1]: true }))
    setShowConditioning(false)
    toast(`"${day.title}" añadido a la semana ✓`, 'ok')
  }
  const copyWeek = (wi: number) => {
    const copy: WeekPlan = JSON.parse(JSON.stringify(weeks[wi]))
    copy.label += ' (copia)'; copy.isCurrent = false
    const w = [...weeks]; w.splice(wi + 1, 0, copy)
    updatePlan({ weeks: w }); setActiveWeek(wi + 1); toast('Semana copiada ✓', 'ok')
  }
  const deleteWeek = (wi: number) => {
    if (weeks.length <= 1) { toast('Debe haber al menos 1 semana', 'warn'); return }
    setConfirmDeleteWeek(wi)
  }
  const confirmDeleteWeekFn = () => {
    const wi = confirmDeleteWeek; if (wi === null) return
    const w = weeks.filter((_, i) => i !== wi)
    updatePlan({ weeks: w }); setActiveWeek(Math.max(0, wi - 1)); setConfirmDeleteWeek(null)
  }
  const setCurrentWeek = (wi: number) =>
    updatePlan({ weeks: weeks.map((wk, i) => ({ ...wk, isCurrent: i === wi })) })

  const addDay = (wi: number) => {
    const days = [...(weeks[wi]?.days || []), emptyDay((weeks[wi]?.days?.length || 0) + 1)]
    updateWeek(wi, { days }); setOpenDays(p => ({ ...p, [days.length - 1]: true }))
  }
  const copyDay = (wi: number, di: number) => {
    const copy: DayPlan = JSON.parse(JSON.stringify(weeks[wi].days[di]))
    copy.title += ' (copia)'
    const days = [...weeks[wi].days]; days.splice(di + 1, 0, copy)
    updateWeek(wi, { days }); toast('Día copiado ✓', 'ok')
  }
  const deleteDay = (wi: number, di: number) =>
    updateWeek(wi, { days: weeks[wi].days.filter((_, i) => i !== di) })
  const moveDay = (wi: number, fromDi: number, toDi: number) => {
    const days = [...weeks[wi].days]
    const [moved] = days.splice(fromDi, 1)
    days.splice(toDi, 0, moved)
    updateWeek(wi, { days })
  }

  const addExercise = (wi: number, di: number, exercise: Exercise) => {
    updateDay(wi, di, { exercises: [...(weeks[wi].days[di]?.exercises || []), exercise] })
  }
  const addRunExercise = (wi: number, di: number) => {
    const run: RunSpec = { reps: 6, distanceM: 200, recoveryM: 100, intensity: 'RPE 5-6' }
    addExercise(wi, di, { name: runDefaultName(run), sets: '6x1', weight: '', isMain: false, comment: '', videoUrl: '', kind: 'run', run, hideRest: true })
  }
  const addLibreExercise = (wi: number, di: number) => addExercise(wi, di, nuevaSesionLibre())
  // El nombre y las series ("NxM" que lee el resto de la app) siguen a la
  // definición de la carrera mientras el nombre sea el automático.
  const updateRun = (wi: number, di: number, ri: number, ex: Exercise, patch: Partial<RunSpec>) => {
    const run: RunSpec = { ...ex.run!, ...patch }
    const wasAuto = !ex.name || ex.name === runDefaultName(ex.run!)
    updateExercise(wi, di, ri, { run, sets: `${run.durationSec ? 1 : run.reps}x1`, ...(wasAuto ? { name: runDefaultName(run) } : {}) })
  }
  const copyExercise = (wi: number, di: number, ri: number) => {
    const copy: Exercise = JSON.parse(JSON.stringify(weeks[wi].days[di].exercises[ri]))
    const exs = [...weeks[wi].days[di].exercises]; exs.splice(ri + 1, 0, copy)
    updateDay(wi, di, { exercises: exs }); toast('Duplicado ✓', 'ok')
  }
  const deleteExercise = (wi: number, di: number, ri: number) => {
    updateDay(wi, di, { exercises: weeks[wi].days[di].exercises.filter((_, i) => i !== ri) })
    if (selectedEx?.wi === wi && selectedEx?.di === di && selectedEx?.ri === ri) setSelectedEx(null)
  }
  const moveExercise = (di: number, fromRi: number, toRi: number) => {
    if (fromRi === toRi) return
    const exs = [...weeks[activeWeek].days[di].exercises]
    const [moved] = exs.splice(fromRi, 1); exs.splice(toRi, 0, moved)
    updateDay(activeWeek, di, { exercises: exs })
  }

  // Vincula el ejercicio ri con el siguiente (ri+1) en una superserie (sin descanso entre ellos).
  // Si ya está vinculado, lo desvincula; si el grupo se queda con 1 solo miembro, también se limpia.
  const toggleSuperset = (wi: number, di: number, ri: number) => {
    const exs = [...weeks[wi].days[di].exercises]
    const current = exs[ri].supersetId
    if (current) {
      exs[ri] = { ...exs[ri], supersetId: undefined }
      const remaining = exs.filter(e => e.supersetId === current)
      if (remaining.length === 1) {
        const idx = exs.findIndex(e => e.supersetId === current)
        if (idx !== -1) exs[idx] = { ...exs[idx], supersetId: undefined }
      }
    } else if (exs[ri + 1]) {
      const groupId = exs[ri + 1].supersetId || `ss_${Date.now()}`
      exs[ri] = { ...exs[ri], supersetId: groupId }
      exs[ri + 1] = { ...exs[ri + 1], supersetId: groupId }
    }
    updateDay(wi, di, { exercises: exs })
  }

  const handleImport = async (clientId: string) => {
    if (!onImportFromClient) return
    setImporting(true)
    const imported = await onImportFromClient(clientId)
    if (imported) { updatePlan({ weeks: imported.weeks, type: imported.type }); toast('Importado ✓', 'ok'); setShowImport(false) }
    else toast('Sin plan', 'warn')
    setImporting(false)
  }

  const selEx = selectedEx ? weeks[selectedEx.wi]?.days[selectedEx.di]?.exercises[selectedEx.ri] : null
  const selLibEx = selEx ? library.find(l => l.name.toLowerCase() === selEx.name.toLowerCase()) : undefined

  return (
    <div className="flex gap-4 h-full min-h-0" onClick={() => setRestPopup(null)}>

      {/* Modales globales */}
      {showSeriesInfo && (
        <SeriesInfoModal
          types={seriesTypes}
          onClose={() => setShowSeriesInfo(false)}
          onManage={() => { setShowSeriesInfo(false); setShowSeriesManager(true) }}
        />
      )}

      <Modal open={showSeriesManager} onClose={() => setShowSeriesManager(false)} title="Gestionar tipos de serie" variant="drawer">
        <SeriesTypesManager
          types={seriesTypes}
          onSave={saveTypes}
          onClose={() => setShowSeriesManager(false)}
        />
      </Modal>

      {/* ── PANEL CENTRAL ── */}
      <div className="flex-1 min-w-0 overflow-y-auto space-y-3">

        {/* Toolbar */}
        <div className="flex items-center gap-2 flex-wrap sticky top-0 bg-bg z-10 pb-2 pt-1">
          <select value={plan.type || ''} onChange={e => updatePlan({ type: e.target.value })}
            className="text-sm bg-card border border-border rounded-lg px-3 py-2 outline-none font-medium">
            {plan.type && !TRAINING_TYPES.find(t => t.value === plan.type) && <option value={plan.type}>{plan.type}</option>}
            {TRAINING_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
          {allClients.length > 0 && (
            <button onClick={() => setShowImport(true)}
              className="flex items-center gap-1.5 px-3 py-2 border border-border rounded-lg text-sm text-muted hover:border-accent hover:text-accent transition-colors">
              <Copy className="w-3.5 h-3.5" /> Importar
            </button>
          )}
          <div className="ml-auto flex items-center gap-2">
            <button onClick={() => setShowSeriesInfo(true)}
              className="flex items-center gap-1.5 px-3 py-2 border border-border rounded-lg text-sm text-muted hover:border-accent hover:text-accent transition-colors">
              <Info className="w-3.5 h-3.5" /> Tipos de serie
            </button>
            <button onClick={() => setShowSeriesManager(true)}
              className="flex items-center gap-1.5 px-3 py-2 border border-border rounded-lg text-sm text-muted hover:border-accent hover:text-accent transition-colors">
              <Pencil className="w-3.5 h-3.5" /> Gestionar
            </button>
          </div>
        </div>

        {/* Semanas: con un plan largo, en tramos desplegables para no dejar una lista de cientos de pestañas */}
        {grupos.length > 0 && (
          <div className="space-y-1.5">
            {grupos.map((g, gi) => {
              const abierto = !!gruposAbiertos[gi]
              const tieneActual = !isTemplate && realWeekIdx >= g.desde && realWeekIdx <= g.hasta
              return (
                <div key={gi} className="border border-border rounded-xl bg-card overflow-hidden">
                  <button type="button" onClick={() => setGruposAbiertos(p => ({ ...p, [gi]: !abierto }))} aria-expanded={abierto}
                    aria-label={`Semanas ${g.desde + 1} a ${g.hasta + 1}`}
                    className="w-full flex items-center gap-2 px-3 py-2 text-sm font-medium text-left hover:bg-bg-alt/60">
                    {abierto ? <ChevronUp className="w-3.5 h-3.5 text-muted" /> : <ChevronDown className="w-3.5 h-3.5 text-muted" />}
                    <span>Semanas {g.desde + 1}–{g.hasta + 1}</span>
                    {tieneActual && <span className="text-[11px] font-bold text-ok bg-ok/10 px-1.5 py-0.5 rounded-full">Semana actual aquí</span>}
                    {!abierto && activeWeek >= g.desde && activeWeek <= g.hasta && <span className="text-[11px] text-muted">· abierta: {weeks[activeWeek]?.label}</span>}
                  </button>
                  {abierto && (
                    <div className="flex items-center gap-1.5 flex-wrap px-3 pb-3">
                      {weeks.slice(g.desde, g.hasta + 1).map((w, i) => botonSemana(w, g.desde + i))}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
        <div className="flex items-center gap-1.5 flex-wrap">
          {grupos.length === 0 && weeks.map((w, wi) => botonSemana(w, wi))}
          <button onClick={addWeek} className="px-3 py-1.5 rounded-lg text-sm border-2 border-dashed border-border text-muted hover:border-accent hover:text-accent transition-all">
            + Semana
          </button>
          {currentWeek && (
            <button onClick={() => setShowBlockPicker(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm border-2 border-dashed border-accent/40 text-accent hover:border-accent transition-all">
              <Layers className="w-3.5 h-3.5" /> Aplicar bloque
            </button>
          )}
          <button onClick={() => setShowWendler(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm border-2 border-dashed border-ok/40 text-ok hover:border-ok transition-all">
            <Dumbbell className="w-3.5 h-3.5" /> Ciclo 5/3/1
          </button>
          <button onClick={() => setShowConditioning(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm border-2 border-dashed border-warn/40 text-warn hover:border-warn transition-all">
            <Flame className="w-3.5 h-3.5" /> Acondicionamiento
          </button>
        </div>

        {/* Semana activa */}
        {currentWeek && (
          <div className="bg-card border border-border rounded-2xl overflow-hidden">
            <div className="px-4 py-2.5 border-b border-border flex items-center gap-2 bg-bg-alt/40">
              <input value={currentWeek.label} onChange={e => updateWeek(activeWeek, { label: e.target.value })}
                className="flex-1 text-sm font-bold bg-transparent outline-none min-w-0 hover:underline focus:underline underline-offset-2" />
              <input value={currentWeek.rpe} onChange={e => updateWeek(activeWeek, { rpe: e.target.value })}
                placeholder="@7" title="RPE objetivo"
                className="w-12 text-[11px] text-center font-mono bg-bg border border-border rounded-md px-1 py-0.5 outline-none" />
              <select value={currentWeek.objetivo ?? ''} aria-label="Objetivo del bloque" title="Objetivo del bloque (mesociclo): el cliente lo ve en Hoy"
                onChange={e => updateWeek(activeWeek, { objetivo: (e.target.value || undefined) as ObjetivoBloque | undefined })}
                className="text-[11px] bg-bg border border-border rounded-md px-1 py-0.5 outline-none max-w-[110px]">
                <option value="">Sin objetivo</option>
                {OBJETIVOS_BLOQUE.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
              </select>
              <button onClick={() => updateWeek(activeWeek, { isDeload: !currentWeek.isDeload })}
                title="Marcar como semana de descarga (deload)"
                className={`p-1.5 rounded-lg transition-colors ${currentWeek.isDeload ? 'text-warn bg-warn/10' : 'text-muted hover:text-warn hover:bg-warn/5'}`}>
                <BatteryLow className="w-3.5 h-3.5" />
              </button>
              {!isTemplate && plan.fechaInicio ? (
                // Con fecha de inicio la semana actual sale del calendario y no se
                // puede fijar a mano: antes este botón guardaba un flag que la app
                // ignoraba, y parecía que cambiaba la semana del cliente.
                <span title={`La semana actual sale de la fecha de inicio del plan (semanas de lunes a domingo)${activeWeek === realWeekIdx ? ' — es esta' : ''}`}
                  className={`p-1.5 rounded-lg ${activeWeek === realWeekIdx ? 'text-ok bg-ok/10' : 'text-muted/40'}`}>
                  <Star className="w-3.5 h-3.5" />
                </span>
              ) : (
                <button onClick={() => setCurrentWeek(activeWeek)} title="Marcar como semana actual"
                  className={`p-1.5 rounded-lg transition-colors ${currentWeek.isCurrent ? 'text-ok bg-ok/10' : 'text-muted hover:text-ok hover:bg-ok/5'}`}>
                  <Star className="w-3.5 h-3.5" />
                </button>
              )}
              <button onClick={() => copyWeek(activeWeek)} className="p-1.5 text-muted hover:text-accent rounded-lg"><Copy className="w-3.5 h-3.5" /></button>
              {confirmDeleteWeek === activeWeek ? (
                <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
                  <span className="text-[11px] text-warn font-semibold">¿Borrar?</span>
                  <button onClick={confirmDeleteWeekFn} className="px-2 py-1 bg-warn text-white rounded text-[11px] font-bold">Sí</button>
                  <button onClick={() => setConfirmDeleteWeek(null)} className="px-2 py-1 border border-border rounded text-[11px] text-muted">No</button>
                </div>
              ) : (
                <button onClick={() => deleteWeek(activeWeek)} className="p-1.5 text-muted hover:text-warn rounded-lg"><Trash2 className="w-3.5 h-3.5" /></button>
              )}
            </div>

            {weeklyVolumeByGroup.length > 0 && (
              <div className="px-4 py-2.5 border-b border-border bg-bg-alt/20 flex flex-wrap gap-1.5">
                {weeklyVolumeByGroup.map(([group, v]) => {
                  const status = getVolumeStatus(group, v.directas + v.indirectas)
                  const color = GROUP_COLORS[group] || GROUP_COLORS['Otros']
                  const desglose = v.indirectas > 0
                    ? `${esN(v.directas)} directas + ${esN(v.indirectas)} indirectas (estimado)`
                    : `${esN(v.directas)} directas`
                  return (
                    <div key={group} title={`${group}: ${desglose}.${status ? ` ${status.label} (rango habitual, no un límite: si progresa y recupera bien, no hace falta cambiarlo).` : ''}`}
                      className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold"
                      style={{ backgroundColor: color + '15', color: `color-mix(in srgb, ${color} 55%, var(--color-ink))` }}>
                      <span>{group}</span>
                      <span className="font-bold">{esN(v.directas)}</span>
                      {v.indirectas > 0 && <span className="opacity-70">+{esN(v.indirectas)} ind.</span>}
                      {status && <span className="opacity-70">· {status.label}</span>}
                    </div>
                  )
                })}
              </div>
            )}

            <div className="divide-y divide-border">
              {currentWeek.days.map((day, di) => (
                <div key={di} className={`group/day ${dragDay === di ? 'opacity-40' : ''}`}
                  onDragOver={e => e.preventDefault()}
                  onDrop={e => { e.preventDefault(); if (dragDay !== null && dragDay !== di) moveDay(activeWeek, dragDay, di); setDragDay(null) }}>
                  {/* Header día */}
                  <div className="flex items-center gap-2 px-4 py-2 hover:bg-bg-alt/20 transition-colors cursor-pointer select-none"
                    onClick={() => setOpenDays(p => ({ ...p, [di]: !p[di] }))}>
                    <span draggable onClick={e => e.stopPropagation()} onDragStart={() => setDragDay(di)} onDragEnd={() => setDragDay(null)}
                      className="cursor-grab active:cursor-grabbing" title="Arrastra para reordenar el día">
                      <GripVertical className="w-3 h-3 text-muted/30 flex-shrink-0" />
                    </span>
                    <div className="flex-1 min-w-0 flex items-center gap-2" onClick={e => e.stopPropagation()}>
                      <input value={day.title} onChange={e => updateDay(activeWeek, di, { title: e.target.value })}
                        className="text-sm font-bold bg-transparent outline-none w-32 hover:underline focus:underline underline-offset-2" />
                      <input value={day.focus} onChange={e => updateDay(activeWeek, di, { focus: e.target.value })}
                        placeholder="foco del día..." className="text-xs text-muted bg-transparent outline-none flex-1 min-w-0" />
                    </div>
                    <span className="text-[11px] text-muted bg-bg-alt border border-border px-2 py-0.5 rounded-full font-medium">{day.exercises.length}ej</span>
                    {day.exercises.length > 0 && (
                      <span title="Duración estimada con los descansos de este plan" className="text-[11px] text-muted bg-bg-alt border border-border px-2 py-0.5 rounded-full font-medium whitespace-nowrap">~{estimarMinutos(day.exercises, plan)} min</span>
                    )}
                    <button onClick={e => { e.stopPropagation(); copyDay(activeWeek, di) }} className="p-1 text-muted hover:text-accent opacity-0 group-hover/day:opacity-100 transition-all"><Copy className="w-3 h-3" /></button>
                    <button onClick={e => { e.stopPropagation(); deleteDay(activeWeek, di) }} className="p-1 text-muted hover:text-warn opacity-0 group-hover/day:opacity-100 transition-all"><Trash2 className="w-3 h-3" /></button>
                    {openDays[di] ? <ChevronUp className="w-3.5 h-3.5 text-muted flex-shrink-0" /> : <ChevronDown className="w-3.5 h-3.5 text-muted flex-shrink-0" />}
                  </div>

                  {openDays[di] && (
                    <div className="border-t border-border/50">

                      {/* CALENTAMIENTO — lista de ejercicios real */}
                      <WarmupSection
                        warmupExercises={day.warmupExercises || []}
                        isOpen={!!openWarmup[di]}
                        onToggle={() => setOpenWarmup(p => ({ ...p, [di]: !p[di] }))}
                        library={library}
                        onAdd={(ex) => {
                          const warmupExercises = [...(day.warmupExercises || []), ex]
                          updateDay(activeWeek, di, { warmupExercises })
                        }}
                        onUpdate={(ri, u) => {
                          const warmupExercises = [...(day.warmupExercises || [])]
                          warmupExercises[ri] = { ...warmupExercises[ri], ...u }
                          updateDay(activeWeek, di, { warmupExercises })
                        }}
                        onDelete={(ri) => {
                          const warmupExercises = (day.warmupExercises || []).filter((_, i) => i !== ri)
                          updateDay(activeWeek, di, { warmupExercises })
                        }}
                        onMove={(fromRi, toRi) => {
                          const warmupExercises = [...(day.warmupExercises || [])]
                          const [moved] = warmupExercises.splice(fromRi, 1)
                          warmupExercises.splice(toRi, 0, moved)
                          updateDay(activeWeek, di, { warmupExercises })
                        }}
                      />

                      {/* Cabecera tabla */}
                      {day.exercises.length > 0 && (
                        <div className="plan-grid grid gap-0 px-4 py-1.5 bg-bg-alt/30 border-b border-border/30">
                          {['', 'EJERCICIO', 'SERIES', 'PESO / INT.', 'REST', ''].map((h, i) => (
                            <p key={i} className={`text-[11px] font-bold uppercase tracking-wider text-muted text-center first:text-left ${i === 4 ? 'hidden sm:block' : ''}`}>{h}</p>
                          ))}
                        </div>
                      )}

                      {/* Filas ejercicios */}
                      <div className="divide-y divide-border/30">
                        {day.exercises.map((ex, ri) => {
                          const isSelected = selectedEx?.wi === activeWeek && selectedEx?.di === di && selectedEx?.ri === ri
                          const ytId = ex.videoUrl ? getYTId(ex.videoUrl) : null
                          const restSets = ex.restSets ?? 90
                          const restAfter = ex.restAfter ?? 120
                          const isRestPopupOpen = restPopup?.wi === activeWeek && restPopup?.di === di && restPopup?.ri === ri
                          const seriesTypeId = ex.seriesType || 'normal'
                          const seriesMeta = seriesTypes.find(s => s.id === seriesTypeId) || seriesTypes[0] || DEFAULT_SERIES_TYPES[0]
                          const painWarning = getPainWarning(ex.name)

                          return (
                            <div key={ri}
                              draggable
                              onDragStart={() => setDragEx({ di, ri })}
                              onDragOver={e => e.preventDefault()}
                              onDrop={e => { e.preventDefault(); if (dragEx && dragEx.di === di && dragEx.ri !== ri) moveExercise(di, dragEx.ri, ri); setDragEx(null) }}
                              onDragEnd={() => setDragEx(null)}
                              className={`transition-colors ${isSelected ? 'bg-accent/4' : 'hover:bg-bg-alt/20'} ${dragEx?.di === di && dragEx?.ri === ri ? 'opacity-40' : ''} ${ex.supersetId ? 'border-l-2 border-warn' : ''}`}>
                              {ex.supersetId && (
                                <p className="px-4 pt-1.5 text-[11px] font-bold uppercase tracking-wider text-warn">🔗 Superserie — sin descanso entre ejercicios</p>
                              )}
                              <div className="plan-grid grid items-center gap-0 px-4 py-2 cursor-pointer"
                                onClick={() => setSelectedEx(isSelected ? null : { wi: activeWeek, di, ri })}>

                                {/* Nº / asa de arrastre */}
                                <div className="flex items-center justify-center cursor-grab active:cursor-grabbing" title="Arrastra para reordenar">
                                  {ex.isMain
                                    ? <span className="w-4 h-4 rounded-full bg-accent flex items-center justify-center text-white text-[8px] font-bold">{ri + 1}</span>
                                    : <span className="text-[11px] text-muted font-bold">{ri + 1}</span>}
                                </div>

                                {/* Nombre */}
                                <div className="flex items-center gap-2 min-w-0 pr-2">
                                  {!ytId && ex.kind !== 'run' && ex.kind !== 'libre' && <MiniaturaPlan nombre={ex.name} />}
                                  <input value={ex.name}
                                    onChange={e => { e.stopPropagation(); updateExercise(activeWeek, di, ri, { name: e.target.value }) }}
                                    onClick={e => e.stopPropagation()}
                                    placeholder="Nombre del ejercicio"
                                    className={`text-sm bg-transparent outline-none w-full truncate ${isSelected ? 'font-semibold text-accent' : 'font-medium'}`}
                                  />
                                  {painWarning && (
                                    <span title={`Molestia articular reciente en ${painWarning} · valora una variante más suave`}
                                      className="flex-shrink-0 text-sm cursor-help">⚠️</span>
                                  )}
                                  {ytId && <img src={`https://img.youtube.com/vi/${ytId}/default.jpg`} className="w-8 h-5 object-cover rounded flex-shrink-0" alt="" />}
                                  {(() => {
                                    const log = logs[`ex_w${activeWeek}_d${di}_r${ri}`]
                                    const n = Object.keys(log?.sets || {}).length
                                    return (<>
                                      {n > 0 && <span className="flex-shrink-0 text-[11px] font-bold text-ok" title="Series registradas por el cliente">{n}×✓</span>}
                                      {log?.substituteName && <span title={`Sustituido por: ${log.substituteName}`} className="flex-shrink-0 text-[11px] font-semibold text-warn">🔄</span>}
                                      {(() => {
                                        // Progresión automática: el objetivo de la próxima sesión, como guía (lib/progresionAuto)
                                        if (isTemplate || n > 0) return null
                                        const obj = objetivoDe(plan, logs, ex, localDateKey())
                                        return obj ? (
                                          <span title={`Progresión: ${obj.motivo}`} aria-label={`Objetivo de ${ex.name}: ${textoObjetivo(obj)}`}
                                            className={`flex-shrink-0 text-[11px] font-bold px-1.5 py-0.5 rounded ${obj.cambio === 'baja' ? 'bg-warn/10 text-warn' : 'bg-ok/10 text-ok'}`}>↗ {textoObjetivo(obj)}</span>
                                        ) : null
                                      })()}
                                    </>)
                                  })()}
                                </div>

                                {ex.kind === 'libre' ? (
                                  <div className="px-2 py-1.5 mx-1 text-xs font-bold text-accent bg-accent/5 border border-accent/20 rounded-lg text-center truncate"
                                    style={{ gridColumn: 'span 2' }} title="Sesión libre — texto y vídeo, se edita al desplegar">
                                    📝 {ex.comment ? 'Texto' : 'Sin texto'}{ex.videoUrl ? ' + vídeo' : ''}
                                  </div>
                                ) : ex.kind === 'run' && ex.run ? (
                                  /* Carrera: un solo resumen legible en vez de series y kg (se edita en el panel) */
                                  <div className="px-2 py-1.5 mx-1 text-xs font-bold text-accent bg-accent/5 border border-accent/20 rounded-lg text-center truncate"
                                    style={{ gridColumn: 'span 2' }} title="Ejercicio de carrera — edítalo al desplegar">
                                    🏃 {runLabel(ex.run)}
                                  </div>
                                ) : (<>
                                {/* Series */}
                                <input value={ex.sets}
                                  onChange={e => { e.stopPropagation(); updateExercise(activeWeek, di, ri, { sets: e.target.value }) }}
                                  onClick={e => e.stopPropagation()}
                                  placeholder="3×10"
                                  className="text-xs font-bold text-center bg-bg border border-border rounded-lg px-2 py-1.5 outline-none focus:ring-2 focus:ring-accent/20 w-full"
                                />

                                {/* Peso */}
                                <input value={ex.weight}
                                  onChange={e => { e.stopPropagation(); updateExercise(activeWeek, di, ri, { weight: e.target.value }) }}
                                  onClick={e => e.stopPropagation()}
                                  placeholder="Peso / Intensidad"
                                  title="Puedes escribir un % (ej. 75%) y se calculará el peso real a partir del 1RM estimado del cliente"
                                  className="text-xs bg-bg border border-border rounded-lg px-2 py-1.5 outline-none focus:ring-2 focus:ring-accent/20 w-full mx-1"
                                />
                                </>)}

                                {/* Rest sets */}
                                <div className="relative hidden sm:flex justify-center" onClick={e => e.stopPropagation()}>
                                  <button
                                    onClick={() => setRestPopup(isRestPopupOpen ? null : { wi: activeWeek, di, ri, field: 'restSets' })}
                                    className={`flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-bold border transition-all w-full justify-center ${
                                      isRestPopupOpen ? 'bg-accent text-white border-accent' : 'bg-bg border-border text-muted hover:border-accent hover:text-accent'
                                    }`}>
                                    <Timer className="w-3 h-3 flex-shrink-0" />
                                    {fmtRest(restSets)}
                                  </button>
                                  {isRestPopupOpen && restPopup?.field === 'restSets' && (
                                    <RestPopup value={restSets} label="Descanso entre series"
                                      onChange={v => updateExercise(activeWeek, di, ri, { restSets: v })}
                                      onClose={() => setRestPopup(null)} />
                                  )}
                                </div>

                                {/* Acciones: lo habitual a un clic, el resto en el menú */}
                                <div className="flex items-center justify-end" onClick={e => e.stopPropagation()}>
                                  <ActionMenu title="Acciones del ejercicio">
                                    <button onClick={() => { if (ri > 0) moveExercise(di, ri, ri - 1) }} disabled={ri === 0}
                                      className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-left hover:bg-bg-alt disabled:opacity-30">
                                      <ChevronUp className="w-3.5 h-3.5 text-muted flex-shrink-0" /> Subir
                                    </button>
                                    <button onClick={() => { if (ri < day.exercises.length - 1) moveExercise(di, ri, ri + 1) }} disabled={ri === day.exercises.length - 1}
                                      className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-left hover:bg-bg-alt disabled:opacity-30">
                                      <ChevronDown className="w-3.5 h-3.5 text-muted flex-shrink-0" /> Bajar
                                    </button>
                                    <button onClick={() => toggleSuperset(activeWeek, di, ri)}
                                      className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-left hover:bg-bg-alt">
                                      <Link2 className={`w-3.5 h-3.5 flex-shrink-0 ${ex.supersetId ? 'text-warn' : 'text-muted'}`} /> {ex.supersetId ? 'Quitar superserie' : 'Superserie con el siguiente'}
                                    </button>
                                    <button onClick={() => updateExercise(activeWeek, di, ri, { isMain: !ex.isMain })}
                                      className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-left hover:bg-bg-alt">
                                      <Star className={`w-3.5 h-3.5 flex-shrink-0 ${ex.isMain ? 'text-accent' : 'text-muted'}`} /> {ex.isMain ? 'Quitar de principales' : 'Marcar como principal'}
                                    </button>
                                    <button onClick={() => copyExercise(activeWeek, di, ri)}
                                      className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-left hover:bg-bg-alt">
                                      <Copy className="w-3.5 h-3.5 text-muted flex-shrink-0" /> Duplicar
                                    </button>
                                    <div className="h-px bg-border my-1" />
                                    <button onClick={() => deleteExercise(activeWeek, di, ri)}
                                      className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-left text-warn hover:bg-warn/5">
                                      <Trash2 className="w-3.5 h-3.5 flex-shrink-0" /> Eliminar
                                    </button>
                                  </ActionMenu>
                                </div>
                              </div>

                              {/* Panel expandido */}
                              {isSelected && (
                                <div className="mx-4 mb-2 rounded-xl border border-accent/20 bg-accent/3 overflow-hidden" onClick={e => e.stopPropagation()}>

                                  {ex.kind === 'run' && ex.run && (
                                    <RunEditor run={ex.run} onChange={patch => updateRun(activeWeek, di, ri, ex, patch)} />
                                  )}

                                  {ex.kind === 'libre' ? (
                                    <LibreEditor exercise={ex} onChange={patch => updateExercise(activeWeek, di, ri, patch)} />
                                  ) : (<>
                                  {/* Tipo serie — info */}
                                  <div className="px-4 py-2.5 border-b border-accent/10 bg-accent/5 flex flex-wrap items-center gap-x-3 gap-y-2">
                                    <span className="text-base">{seriesMeta?.emoji}</span>
                                    <div className="flex-1 min-w-[140px]">
                                      <p className="text-xs font-bold text-accent">{seriesMeta?.label}</p>
                                      <p className="text-[11px] text-muted leading-tight">{seriesMeta?.desc}</p>
                                    </div>
                                    <select value={seriesTypeId}
                                      onChange={e => updateExercise(activeWeek, di, ri, { seriesType: e.target.value })}
                                      aria-label="Tipo de serie"
                                      className="text-[11px] font-bold bg-card border border-accent/20 rounded-lg px-2 py-1 outline-none focus:ring-2 focus:ring-accent/20 cursor-pointer flex-shrink-0">
                                      {seriesTypes.map(t => (
                                        <option key={t.id} value={t.id}>{t.emoji} {t.label}</option>
                                      ))}
                                    </select>
                                    <button onClick={() => setShowSeriesInfo(true)}
                                      className="flex items-center gap-1 px-2 py-1 bg-card border border-accent/20 rounded-lg text-[11px] text-accent font-semibold hover:bg-accent/5 flex-shrink-0">
                                      <Info className="w-3 h-3" /> Saber más
                                    </button>
                                  </div>

                                  {/* Papel: competición / variante / accesorio. Sin marcar, se deduce del nombre (solo una ayuda) */}
                                  <div className="px-4 py-2.5 border-b border-accent/10 flex flex-wrap items-center gap-x-3 gap-y-2">
                                    <div className="flex-1 min-w-[140px]">
                                      <p className="text-xs font-bold text-ink">Papel en el plan</p>
                                      <p className="text-[11px] text-muted leading-tight">
                                        {ex.papel ? PAPELES.find(p => p.id === ex.papel)?.desc : 'Se deduce del nombre; cámbialo si no acierta'}
                                      </p>
                                    </div>
                                    <select value={ex.papel ?? ''}
                                      onChange={e => updateExercise(activeWeek, di, ri, { papel: (e.target.value || undefined) as PapelEjercicio | undefined })}
                                      aria-label="Papel del ejercicio"
                                      className="text-[11px] font-bold bg-card border border-border rounded-lg px-2 py-1 outline-none focus:ring-2 focus:ring-accent/20 cursor-pointer flex-shrink-0">
                                      <option value="">Automático ({etiquetaPapel(papelDe(ex))}{clasificarLevantamiento(ex.name) ? '' : ', no es un levantamiento'})</option>
                                      {PAPELES.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
                                    </select>
                                  </div>

                                  {painWarning && (
                                    <div className="mx-3 mt-3 flex items-center gap-2 px-3 py-2 bg-warn/10 border border-warn/30 rounded-lg text-xs text-warn font-medium">
                                      <span>⚠️</span>
                                      <span>Molestia activa en {painWarning} (últimos 7 días) · Considerar una variante más suave para este ejercicio</span>
                                    </div>
                                  )}
                                  <div className="grid grid-cols-2 divide-x divide-border/50">
                                    <div className="p-3 space-y-2">
                                      <input value={ex.comment}
                                        onChange={e => updateExercise(activeWeek, di, ri, { comment: e.target.value })}
                                        placeholder="Indicaciones técnicas para el alumno..."
                                        className="w-full text-xs text-muted bg-bg border border-border/50 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-accent/20" />
                                      <div className="space-y-1">
                                        <div className="flex items-center gap-2">
                                          <Target className="w-3.5 h-3.5 text-muted flex-shrink-0" />
                                          <input value={ex.rir || ''} aria-label="RIR objetivo"
                                            onChange={e => updateExercise(activeWeek, di, ri, { rir: e.target.value.replace(/[^0-9\-–]/g, '').slice(0, 5) })}
                                            onBlur={e => { const n = normalizeRirTarget(e.target.value); if (n !== (ex.rir || '')) updateExercise(activeWeek, di, ri, { rir: n }) }}
                                            inputMode="numeric" placeholder="RIR objetivo (ej. 2-3) — opcional"
                                            className="flex-1 text-xs bg-bg border border-border/50 rounded-lg px-2.5 py-1.5 outline-none focus:ring-2 focus:ring-accent/20" />
                                        </div>
                                        <div className="flex flex-wrap gap-1 pl-5">
                                          {RIR_PRESETS.map(p => (
                                            <button key={p} onClick={() => updateExercise(activeWeek, di, ri, { rir: p })} aria-pressed={ex.rir === p}
                                              className={`px-2 py-0.5 rounded-md text-[11px] font-bold border transition-all ${ex.rir === p ? 'bg-ink text-white border-ink' : 'border-border text-muted hover:border-accent'}`}>
                                              RIR {p}
                                            </button>
                                          ))}
                                          {ex.rir && (
                                            <button onClick={() => updateExercise(activeWeek, di, ri, { rir: '' })}
                                              className="px-2 py-0.5 rounded-md text-[11px] font-bold text-muted hover:text-warn">
                                              Quitar
                                            </button>
                                          )}
                                        </div>
                                      </div>
                                      <div className="space-y-1">
                                        <div className="flex items-center gap-2">
                                          <Gauge className="w-3.5 h-3.5 text-muted flex-shrink-0" />
                                          <input value={ex.tempo || ''}
                                            onChange={e => updateExercise(activeWeek, di, ri, { tempo: e.target.value })}
                                            placeholder="Tempo (ej. 3-1-1-0) — opcional"
                                            className="flex-1 text-xs bg-bg border border-border/50 rounded-lg px-2.5 py-1.5 outline-none focus:ring-2 focus:ring-accent/20" />
                                        </div>
                                        <div className="flex flex-wrap gap-1 pl-5">
                                          {TEMPO_PRESETS.map(p => (
                                            <button key={p} onClick={() => updateExercise(activeWeek, di, ri, { tempo: p })}
                                              className={`px-2 py-0.5 rounded-md text-[11px] font-bold border transition-all ${ex.tempo === p ? 'bg-ink text-white border-ink' : 'border-border text-muted hover:border-accent'}`}>
                                              {p}
                                            </button>
                                          ))}
                                          {ex.tempo && (
                                            <button onClick={() => updateExercise(activeWeek, di, ri, { tempo: '' })}
                                              className="px-2 py-0.5 rounded-md text-[11px] font-bold text-muted hover:text-warn">
                                              Quitar
                                            </button>
                                          )}
                                        </div>
                                      </div>
                                      <div className="flex items-center gap-2">
                                        <Video className="w-3.5 h-3.5 text-muted flex-shrink-0" />
                                        <input value={ex.videoUrl || ''}
                                          onChange={e => updateExercise(activeWeek, di, ri, { videoUrl: e.target.value })}
                                          placeholder="URL vídeo YouTube..."
                                          className="flex-1 text-xs bg-bg border border-border/50 rounded-lg px-2.5 py-1.5 outline-none focus:ring-2 focus:ring-accent/20" />
                                      </div>
                                      <button onClick={() => updateExercise(activeWeek, di, ri, { requiresVideo: !ex.requiresVideo })}
                                        className={`w-full flex items-center gap-2 py-2 px-3 rounded-lg text-xs font-semibold border transition-all ${
                                          ex.requiresVideo ? 'bg-warn/10 border-warn/30 text-warn' : 'border-border/50 text-muted hover:border-warn/40 hover:text-warn'
                                        }`}>
                                        <span>📹</span>
                                        {ex.requiresVideo ? '✓ Pidiendo vídeo de ejecución' : 'Pedir vídeo de ejecución al cliente'}
                                      </button>
                                      <button onClick={() => updateExercise(activeWeek, di, ri, { enReadaptacion: !ex.enReadaptacion })}
                                        title="El cliente puntúa el dolor percibido (0-10) al terminar este ejercicio — para saber si la carga está en la ventana terapéutica"
                                        className={`w-full flex items-center gap-2 py-2 px-3 rounded-lg text-xs font-semibold border transition-all ${
                                          ex.enReadaptacion ? 'bg-warn/10 border-warn/30 text-warn' : 'border-border/50 text-muted hover:border-warn/40 hover:text-warn'
                                        }`}>
                                        <span>🩹</span>
                                        {ex.enReadaptacion ? '✓ En readaptación — pide dolor EVA 0-10' : 'Marcar como terapéutico / en readaptación'}
                                      </button>
                                      {ex.kind !== 'run' && ex.kind !== 'libre' && esConMancuernas(ex.name) && (
                                        <div className="w-full flex items-center gap-1.5 py-1.5 px-3 rounded-lg text-xs border border-border/50" role="radiogroup" aria-label={`Peso de ${ex.name}`}>
                                          <span aria-hidden>⚖️</span><span className="text-muted font-semibold mr-auto">Peso</span>
                                          {([[undefined, `Como el plan (${plan.pesoMancuernas === 'por_mancuerna' ? 'una' : 'total'})`], [false, 'Total'], [true, 'Una mancuerna']] as [boolean | undefined, string][]).map(([v, label]) => (
                                            <button key={label} type="button" role="radio" aria-checked={ex.pesoPorLado === v}
                                              onClick={() => updateExercise(activeWeek, di, ri, { pesoPorLado: v })}
                                              className={`px-2 py-1 rounded-md font-semibold ${ex.pesoPorLado === v ? 'bg-accent/10 text-accent' : 'text-muted hover:text-ink'}`}>{label}</button>
                                          ))}
                                        </div>
                                      )}
                                      {ex.kind !== 'run' && !esConMancuernas(ex.name) && (
                                        <button onClick={() => updateExercise(activeWeek, di, ri, { pesoPorLado: !ex.pesoPorLado })} aria-pressed={!!ex.pesoPorLado}
                                          title="Mancuernas, máquinas unilaterales, polea a una mano: el cliente apunta el peso de un lado y el volumen cuenta el doble"
                                          className={`w-full flex items-center gap-2 py-2 px-3 rounded-lg text-xs font-semibold border transition-all ${
                                            ex.pesoPorLado ? 'bg-accent/10 border-accent/30 text-accent' : 'border-border/50 text-muted hover:border-accent/40 hover:text-accent'
                                          }`}>
                                          <span>⚖️</span>
                                          {ex.pesoPorLado ? '✓ Peso por lado (el volumen cuenta doble)' : 'Peso por lado (unilateral)'}
                                        </button>
                                      )}
                                      {ex.kind !== 'run' && (
                                        <button onClick={() => updateExercise(activeWeek, di, ri, { testRM: !ex.testRM || undefined })} aria-pressed={!!ex.testRM}
                                          title="Ese día el cliente sube hasta su máximo (RM o AMRAP): su mejor serie fija la marca con la que se calculan los % de las semanas siguientes"
                                          className={`w-full flex items-center gap-2 py-2 px-3 rounded-lg text-xs font-semibold border transition-all ${
                                            ex.testRM ? 'bg-accent/10 border-accent/30 text-accent' : 'border-border/50 text-muted hover:border-accent/40 hover:text-accent'
                                          }`}>
                                          <span>🎯</span>
                                          {ex.testRM ? '✓ Test de RM: su mejor serie fija la marca' : 'Test de RM (tomar marca)'}
                                        </button>
                                      )}
                                      {ex.kind !== 'run' && (
                                        <BackoffEditor exercise={ex} onChange={patch => updateExercise(activeWeek, di, ri, patch)} />
                                      )}
                                      {!isTemplate && ex.name.trim() && admiteProgresion(ex) && (
                                        <div className="px-3 py-2.5 rounded-lg border border-border/50 space-y-2" role="group" aria-label={`Progresión de ${ex.name}`}>
                                          <p className="text-xs font-semibold flex items-center gap-1.5"><span aria-hidden>↗</span> Progresión automática <span className="font-normal text-muted">(en todas las semanas)</span></p>
                                          <ProgresionRegla nombre={ex.name} regla={plan.progresion?.ejercicios?.[ex.name.trim().toLowerCase()]}
                                            heredada={resumenRegla(plan.progresion?.defecto)}
                                            onChange={r => updatePlan({ progresion: conRegla(plan, ex.name, r) })} />
                                        </div>
                                      )}
                                      {ex.kind !== 'run' && (
                                        <PlanBEditor exercise={ex} library={library} libraryMap={libraryMap}
                                          onChange={patch => updatePlan({ weeks: conPlanB(weeks, ex.name, patch).weeks })} />
                                      )}
                                    </div>
                                    <div className="p-3 space-y-3">
                                      <div className="flex items-center gap-1.5">
                                        <Timer className="w-3.5 h-3.5 text-accent" />
                                        <p className="text-[11px] font-bold uppercase tracking-wider text-accent">Tiempos de descanso</p>
                                      </div>
                                      <div className="space-y-1.5">
                                        <p className="text-[11px] text-muted font-semibold uppercase tracking-wider">Entre series</p>
                                        <div className="flex flex-wrap gap-1">
                                          {REST_PRESETS.map(p => (
                                            <button key={p} onClick={() => updateExercise(activeWeek, di, ri, { restSets: p })}
                                              className={`px-2 py-1 rounded-md text-[11px] font-bold border transition-all ${restSets === p ? 'bg-ink text-white border-ink' : 'border-border text-muted hover:border-accent'}`}>
                                              {fmtRest(p)}
                                            </button>
                                          ))}
                                        </div>
                                      </div>
                                      <div className="space-y-1.5">
                                        <p className="text-[11px] text-muted font-semibold uppercase tracking-wider">Tras el ejercicio</p>
                                        <div className="flex flex-wrap gap-1">
                                          {REST_PRESETS.map(p => (
                                            <button key={p} onClick={() => updateExercise(activeWeek, di, ri, { restAfter: p })}
                                              className={`px-2 py-1 rounded-md text-[11px] font-bold border transition-all ${restAfter === p ? 'bg-ink text-white border-ink' : 'border-border text-muted hover:border-accent'}`}>
                                              {fmtRest(p)}
                                            </button>
                                          ))}
                                        </div>
                                      </div>
                                      {/* Toggle mostrar/ocultar timer al cliente */}
                                      <div
                                        onClick={() => updateExercise(activeWeek, di, ri, { hideRest: !ex.hideRest })}
                                        className={`flex items-center justify-between px-3 py-2 rounded-xl border cursor-pointer transition-all mt-1 ${
                                          ex.hideRest
                                            ? 'bg-warn/5 border-warn/30'
                                            : 'bg-ok/5 border-ok/20'
                                        }`}>
                                        <div>
                                          <p className="text-[11px] font-bold text-ink">Mostrar timer al cliente</p>
                                          <p className="text-[11px] text-muted">
                                            {ex.hideRest ? 'Oculto — el cliente no verá la cuenta atrás' : 'Visible — el cliente verá el descanso'}
                                          </p>
                                        </div>
                                        <div className={`w-8 h-5 rounded-full flex items-center px-0.5 transition-all flex-shrink-0 ${ex.hideRest ? 'bg-warn/40' : 'bg-ok'}`}>
                                          <div className={`w-4 h-4 bg-card rounded-full shadow transition-all ${ex.hideRest ? 'translate-x-0' : 'translate-x-3'}`} />
                                        </div>
                                      </div>
                                    </div>
                                  </div>
                                  </>)}
                                </div>
                              )}
                            </div>
                          )
                        })}
                      </div>

                      <div className="px-4 py-2 flex flex-wrap gap-2">
                        <button onClick={() => setPickerFor({ dayIdx: di })}
                          className="flex-1 border border-dashed border-border rounded-lg py-2 text-xs text-muted hover:border-accent hover:text-accent transition-all flex items-center justify-center gap-1.5">
                          <Plus className="w-3.5 h-3.5" /> Añadir ejercicio
                        </button>
                        <button onClick={() => addRunExercise(activeWeek, di)}
                          title="Tiradas por metros o test de tiempo, con registro de tiempo y ritmo"
                          className="border border-dashed border-border rounded-lg py-2 px-4 text-xs text-muted hover:border-accent hover:text-accent transition-all flex items-center justify-center gap-1.5">
                          🏃 Añadir carrera
                        </button>
                        <button onClick={() => addLibreExercise(activeWeek, di)}
                          title="Un bloque con texto y vídeo, sin series ni kilos: movilidad, una clase grabada, cardio libre…"
                          className="border border-dashed border-border rounded-lg py-2 px-4 text-xs text-muted hover:border-accent hover:text-accent transition-all flex items-center justify-center gap-1.5">
                          📝 Añadir sesión libre
                        </button>
                      </div>

                      {/* VUELTA A LA CALMA — al final, con la misma lista que el calentamiento */}
                      <WarmupSection
                        tipo="vuelta"
                        warmupExercises={day.cooldownExercises || []}
                        isOpen={!!openCooldown[di]}
                        onToggle={() => setOpenCooldown(p => ({ ...p, [di]: !p[di] }))}
                        library={library}
                        onAdd={(ex) => updateDay(activeWeek, di, { cooldownExercises: [...(day.cooldownExercises || []), ex] })}
                        onUpdate={(ri, u) => {
                          const cooldownExercises = [...(day.cooldownExercises || [])]
                          cooldownExercises[ri] = { ...cooldownExercises[ri], ...u }
                          updateDay(activeWeek, di, { cooldownExercises })
                        }}
                        onDelete={(ri) => updateDay(activeWeek, di, { cooldownExercises: (day.cooldownExercises || []).filter((_, i) => i !== ri) })}
                        onMove={(fromRi, toRi) => {
                          const cooldownExercises = [...(day.cooldownExercises || [])]
                          const [moved] = cooldownExercises.splice(fromRi, 1)
                          cooldownExercises.splice(toRi, 0, moved)
                          updateDay(activeWeek, di, { cooldownExercises })
                        }}
                      />

                      <DayTestsSection
                        testIds={day.testIds || []}
                        tests={testCatalog}
                        onChange={testIds => updateDay(activeWeek, di, { testIds })}
                      />
                    </div>
                  )}
                </div>
              ))}

              <div className="px-4 py-3 border-t border-border/50 bg-bg-alt/10">
                <button onClick={() => addDay(activeWeek)}
                  className="w-full border border-dashed border-border rounded-lg py-2 text-xs text-muted hover:border-accent hover:text-accent transition-all flex items-center justify-center gap-1.5">
                  <Plus className="w-3.5 h-3.5" /> Añadir día
                </button>
              </div>
            </div>
          </div>
        )}

        {!weeks.length && (
          <div className="text-center py-16 text-muted border-2 border-dashed border-border rounded-2xl">
            <p className="text-sm font-medium mb-2">Sin semanas todavía</p>
            <button onClick={addWeek} className="text-accent hover:underline text-sm font-semibold">+ Añadir primera semana</button>
          </div>
        )}
      </div>

      {/* Panel derecho analytics */}
      <div className={`flex-shrink-0 transition-all duration-200 overflow-hidden ${wide && selEx ? 'w-72' : 'w-0'}`}>
        {wide && selEx && selectedEx && (
          <ExerciseAnalyticsPanel
            ex={selEx} libEx={selLibEx} logs={logs} plan={plan}
            exName={selEx.name} clientName={clientName}
            seriesTypes={seriesTypes}
            onClose={() => setSelectedEx(null)}
          />
        )}
      </div>

      {!wide && selEx && selectedEx && (
        <Modal open onClose={() => setSelectedEx(null)} variant="drawer" bare ariaLabel={`Análisis de ${selEx.name}`}>
          <ExerciseAnalyticsPanel
            ex={selEx} libEx={selLibEx} logs={logs} plan={plan}
            exName={selEx.name} clientName={clientName}
            seriesTypes={seriesTypes}
            onClose={() => setSelectedEx(null)}
          />
        </Modal>
      )}

      <Modal open={!!pickerFor} onClose={() => setPickerFor(null)} title="Añadir ejercicio" maxWidth="max-w-2xl" variant="drawer">
        {pickerFor && (
          <ExercisePicker library={library}
            onSelect={ex => addExercise(activeWeek, pickerFor.dayIdx, ex)}
            onClose={() => setPickerFor(null)} />
        )}
      </Modal>

      <Modal open={showImport} onClose={() => setShowImport(false)} title="Importar plan de otro cliente" variant="drawer">
        <div className="space-y-2">
          <p className="text-sm text-muted mb-3">Copia el plan de otro cliente:</p>
          {allClients.map(c => (
            <button key={c.id} onClick={() => handleImport(c.id)} disabled={importing}
              className="w-full flex items-center gap-3 px-4 py-3 bg-bg border border-border rounded-xl hover:border-accent text-left transition-all">
              <div className="w-8 h-8 rounded-full bg-accent/10 flex items-center justify-center text-xs font-bold text-accent flex-shrink-0">{c.name[0]}</div>
              <span className="text-sm font-medium">{c.name} {c.surname}</span>
            </button>
          ))}
        </div>
      </Modal>

      <Modal open={showBlockPicker} onClose={() => setShowBlockPicker(false)} title="Aplicar bloque de periodización" variant="drawer">
        <div className="space-y-2">
          <div className="flex items-center justify-between mb-1">
            <p className="text-sm text-muted flex-1">
              Genera nuevas semanas clonando los días/ejercicios de "{currentWeek?.label}", ajustando el RPE objetivo y marcando la descarga según el bloque.
            </p>
            <button onClick={() => setShowBlockManager(true)}
              className="flex items-center gap-1 px-2.5 py-1.5 border border-border rounded-lg text-xs font-semibold text-muted hover:border-accent hover:text-accent flex-shrink-0 ml-2">
              <Pencil className="w-3 h-3" /> Editar
            </button>
          </div>
          {periodizationBlocks.map(block => (
            <button key={block.id} onClick={() => applyBlock(block)}
              className="w-full flex items-center gap-3 px-4 py-3 bg-bg border border-border rounded-xl hover:border-accent text-left transition-all">
              <div className="w-9 h-9 rounded-xl bg-accent/10 flex items-center justify-center flex-shrink-0"><Layers className="w-4 h-4 text-accent" /></div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold">{block.label}</p>
                <p className="text-xs text-muted">{block.desc}</p>
              </div>
            </button>
          ))}
        </div>
      </Modal>

      <Modal open={showBlockManager} onClose={() => setShowBlockManager(false)} title="Gestionar bloques de periodización" variant="drawer">
        <BlockManager blocks={periodizationBlocks} onSave={savePeriodizationBlocks} onClose={() => setShowBlockManager(false)} />
      </Modal>

      <Modal open={showWendler} onClose={() => setShowWendler(false)} title="Generar ciclo 5/3/1">
        <WendlerModal onGenerate={applyWendlerCycle} onClose={() => setShowWendler(false)} />
      </Modal>

      <Modal open={showConditioning} onClose={() => setShowConditioning(false)} title="Bloques de acondicionamiento">
        <ConditioningModal trainerId={trainerId} onApply={applyConditioningDay} onClose={() => setShowConditioning(false)} />
      </Modal>
    </div>
  )
}
