import { useState, useEffect, useRef, useCallback, useMemo, Fragment } from 'react'
import { objetivoDe } from '../../lib/progresionAuto'
import { resolverPesoDia, unidadPeso, ayudaPeso } from '../../lib/pesoMancuerna'
import { kg } from '../../lib/formatoKg'
import {
  MoreHorizontal, Trophy,
  Plus, Flame, X, CheckCircle2, Repeat
} from 'lucide-react'
import { DayPlan, TrainingPlan, TrainingLogs, LogSet, Sustitucion } from '../../types'
import { CalculadoraDiscos } from './CalculadoraDiscos'
import { supabase } from '../../lib/supabase'
import { estimate1RM, parsePercentWeight, resolveWeightFromPercent, getVbtSuggestedWeightChange, getTargetRangeLabel, tracksVelocity } from '../../lib/strength'
import { perfilVbt, puntosCargaVelocidad } from '../../lib/vbt'
import { etiquetaSerie, precargarBackoff, resumenSeries } from '../../lib/backoff'
import { marcaDeReferencia, textoOrigen } from '../../lib/marcaRM'
import { sendPush } from '../../lib/usePushNotifications'
import { avisoFinSesion } from '../../lib/avisoEntrenador'
import { compressVideo } from '../../lib/videoCompress'
import { parseSet, NextSetInfo, MOLESTIA_EMOJI } from './active-workout/utils'
import { MiniaturaEjercicio } from './MiniaturaEjercicio'
import { SesionLibre } from './active-workout/SesionLibre'
import { RestTimer } from './active-workout/RestTimer'
import { VideoFeedbackButton } from './active-workout/VideoFeedbackButton'
import { AnalizarMiSerie } from './active-workout/AnalizarMiSerie'
import { tecnicaParaCliente } from '../../lib/tecnica/tipos'
import { TempoWidget } from './active-workout/TempoWidget'
import { SetRow } from './active-workout/SetRow'
import { ResumenEjercicio } from './active-workout/ResumenEjercicio'
import { RunSets } from './active-workout/RunSets'
import { PrAlert } from './active-workout/PrAlert'
import { AvisoDeshacer } from './active-workout/AvisoDeshacer'
import { restaurarFila, restaurarLog, sigueVigente, type PuntoDeshacer } from '../../lib/deshacerSerie'
import { DayTestsCard } from './active-workout/DayTestsCard'
import { WorkoutHeader } from './active-workout/WorkoutHeader'
import { FinishWorkoutModal } from './active-workout/FinishWorkoutModal'
import { ExerciseEvaTracker } from './active-workout/ExerciseEvaTracker'
import { RequiredVideoUpload } from './active-workout/RequiredVideoUpload'
import { ExerciseSubstitution } from './active-workout/ExerciseSubstitution'
import { useTestCatalog, useTestResultados } from '../../lib/testCatalog'
import { useClientPain } from '../../lib/clientPain'
import { localDateKey } from '../../lib/dates'
import { estadoCalibracion, type Sensacion } from '../../lib/calibracion'
import { DEMO_REACTIONS_MAP, isDemoClientId } from '../../lib/demo-data-extra'
import { useTrainerExerciseNames } from '../../lib/clientExerciseLibrary'
import { useTrainerMetricSettings } from '../../lib/progresoSections'
import { guessZonaForExercise } from '../../lib/exerciseAlternatives'
import { construirSustitucion } from '../../lib/sustitucion'
import { useLibraryMuscleMap, getMuscleGroup } from '../trainer/progreso-tab/helpers'
import { streakDays } from '../../lib/progressSummary'
import { latestPreviousLog, mismoEjercicioEnOtrasSemanas } from '../../lib/previousSession'
import { FinishedScreen } from './active-workout/FinishedScreen'
import { semanaResumen, semanasCompletasSeguidas } from '../../lib/hoyResumen'
import { mantenerPantallaEncendida } from '../../lib/pantallaEncendida'
import { FocusWorkout } from './active-workout/FocusWorkout'
import { VueltaCalma } from './active-workout/VueltaCalma'
import { NotaAntes } from './active-workout/NotaAntes'
import { FichaEjercicio } from './active-workout/FichaEjercicio'
import { historialPorEjercicio } from '../../lib/historialEjercicio'
import type { TipoSerie } from '../../lib/tipoSerie'
import { volumenSeries } from '../../lib/volumen'

interface Props {
  day: DayPlan
  dayKey: string
  plan: TrainingPlan
  logs: TrainingLogs
  onLogsChange: (logs: TrainingLogs) => void
  onFinish: () => void
  // Sin onBack, el botón de "atrás" abre el mismo modal de terminar que el
  // resto de salidas (comportamiento por defecto de esta pantalla). Con
  // onBack, quien la usa decide qué significa "atrás" — minimizar a una
  // píldora flotante (cliente en Hoy) o cerrar sin más (entrenador en vivo).
  onBack?: () => void
  trainerId?: string
  clientName?: string   // solo para mostrar de quién es la sesión en modo entrenador
  /** Nombre del cliente que entrena (su propia app): va en el aviso al entrenador al terminar. */
  nombreCliente?: string
  trainerMode?: boolean // el entrenador está registrando la sesión desde su propio dispositivo
  /** Cuándo se abrió (ms): el cronómetro sigue desde ahí aunque la pantalla se esconda en la barra y vuelva. */
  inicio?: number
  /** Cada vez que cambia (y no es 0), abre el «Terminar»: es el botón Terminar de la barra del entreno en curso. */
  pedirTerminar?: number
  /** Series hechas y totales del día, para la barra del entreno en curso. */
  onProgreso?: (p: { hechas: number; total: number }) => void
}

export function ActiveWorkout({ day: dayPlan, dayKey, plan, logs, onLogsChange, onFinish, onBack, trainerId, clientName, nombreCliente, trainerMode, inicio, pedirTerminar, onProgreso }: Props) {
  // Con mancuernas, cada ejercicio ya sabe si se apunta por mancuerna o en total (lib/pesoMancuerna)
  const day = useMemo(() => resolverPesoDia(dayPlan, plan), [dayPlan, plan])
  const dayKeyMatch = dayKey.match(/^w(\d+)_d(\d+)$/)
  const weekIdx = dayKeyMatch ? parseInt(dayKeyMatch[1]) : 0
  const dayIdx = dayKeyMatch ? parseInt(dayKeyMatch[2]) : 0
  const [reactionEmoji, setReactionEmoji] = useState<string | null>(null)
  const [reactionComment, setReactionComment] = useState('')
  const [showReactionComment, setShowReactionComment] = useState(false)
  // 🤕 "Con molestias" al terminar la sesión — igual que el clasificador del
  // check-in diario, pero sin ambigüedad: si eliges este emoji ya nos dices
  // que es una molestia, así que vamos directos a pedir la zona.
  const [molestiaZona, setMolestiaZona] = useState<string | null>(null)
  const { addEntry: addPainEntry } = useClientPain(plan.clientId, trainerId)

  // "Pesos sugeridos" en vivo (objetivo de hoy + sugerencia VBT) — el
  // entrenador que prefiere ajustar el peso él mismo en vez de que el
  // cliente vea un algoritmo durante la serie puede desactivarlo en
  // Ajustes > Métricas activas, mismo interruptor que ya usa el análisis
  // de Progreso (lib/progresoSections.ts) — activo por defecto.
  const metricasActivas = useTrainerMetricSettings(trainerId)
  const showPesosSugeridos = !metricasActivas || metricasActivas.has('pesos_sugeridos')

  // Pruebas físicas pedidas para este día del plan (Cooper, salto, etc.) — el
  // cliente mete su resultado aquí y va directo a Progreso > Pruebas del
  // entrenador, sin que haga falta decírselo aparte.
  const { tests: testCatalog } = useTestCatalog(trainerId)
  const { resultados: testResultados, addResultado: addTestResultado } = useTestResultados(plan.clientId)
  const dayTests = (day?.testIds || [])
    .map(id => testCatalog.find(t => t.id === id))
    .filter((t): t is NonNullable<typeof t> => !!t)
  const todayDate = localDateKey()
  const testResultadosHoy = Object.fromEntries(
    testResultados.filter(r => r.fecha === todayDate).map(r => [r.test_id, r])
  )
  const submitTestResult = (testId: string, valor: number) => {
    if (!trainerId) return
    addTestResultado(trainerId, testId, valor, todayDate, '')
  }

  type SetState = { weight: string; reps: string; done: boolean; rir?: number; velocity?: number; timeSec?: number; distanceM?: number; isTest?: boolean; tipo?: TipoSerie }
  const [sets, setSets] = useState<Record<number, Record<number, SetState>>>(() => {
    const initial: Record<number, Record<number, SetState>> = {}
    day?.exercises.forEach((ex, ri) => {
      const key = `ex_${dayKey}_r${ri}`
      const log = logs[key]
      const { numSets, numReps } = parseSet(ex.sets)
      const totalSaved = Math.max(numSets, Object.keys(log?.sets || {}).length)
      initial[ri] = {}
      for (let si = 0; si < totalSaved; si++) {
        initial[ri][si] = {
          weight: log?.sets?.[si]?.weight || '',
          reps: log?.sets?.[si]?.reps || String(numReps),
          done: log?.done || false,
          rir: log?.sets?.[si]?.rir,
          velocity: log?.sets?.[si]?.velocity,
          timeSec: log?.sets?.[si]?.timeSec,
          distanceM: log?.sets?.[si]?.distanceM,
          isTest: log?.sets?.[si]?.isTest,
          tipo: log?.sets?.[si]?.tipo,
        }
      }
    })
    return initial
  })

  const logsRef = useRef(logs)
  useEffect(() => { logsRef.current = logs }, [logs])

  // Sustitución de ejercicio (ej. las mancuernas están cogidas y hace la
  // variante con barra) — se guarda en el log de esa sesión, no cambia el
  // plan prescrito, así que el entrenador ve tanto lo previsto como lo que
  // realmente se hizo.
  const [substitutions, setSubstitutions] = useState<Record<number, string>>(() => {
    const initial: Record<number, string> = {}
    day?.exercises.forEach((_, ri) => {
      const name = logs[`ex_${dayKey}_r${ri}`]?.substituteName
      if (name) initial[ri] = name
    })
    return initial
  })
  // La biblioteca real del entrenador: de ahí salen las alternativas sugeridas y la búsqueda (último recurso).
  const { names: libraryNames } = useTrainerExerciseNames(trainerId)
  const libraryMuscleMap = useLibraryMuscleMap(libraryNames)
  const [expandedHistory, setExpandedHistory] = useState<number | null>(null)
  const [uploadingVideoRi, setUploadingVideoRi] = useState<number | null>(null)

  // Vídeo de ejecución que el entrenador pide para un ejercicio concreto
  // (ex.requiresVideo) — a diferencia del vídeo-feedback asíncrono de abajo,
  // este se sube y queda adjunto al propio registro (videoEjecucion), visible
  // de inmediato, sin pasar por un ciclo de petición/respuesta.
  const uploadExerciseVideo = useCallback(async (ri: number, rawFile: File) => {
    if (rawFile.size > 100 * 1024 * 1024) { alert('Máximo 100MB'); return }
    setUploadingVideoRi(ri)
    if (isDemoClientId(plan.clientId)) {
      const demoKey = `ex_${dayKey}_r${ri}`
      onLogsChange({ ...logsRef.current, [demoKey]: { ...logsRef.current[demoKey], videoEjecucion: URL.createObjectURL(rawFile) } })
      setUploadingVideoRi(null)
      return
    }
    const file = await compressVideo(rawFile) // solo revisión visual de técnica, sí se puede comprimir
    const ext = file.name.split('.').pop()
    // El id del cliente va primero en la ruta para que la política de Storage
    // pueda comprobar quién es el dueño (antes la ruta no llevaba ningún id y
    // cualquier usuario autenticado podía leer/subir aquí sin restricción).
    const path = `${plan.clientId}/${dayKey}/r${ri}_${Date.now()}.${ext}`
    const { error } = await supabase.storage.from('exercise-videos').upload(path, file, { upsert: true })
    if (error) { alert('Error al subir vídeo'); setUploadingVideoRi(null); return }
    const key = `ex_${dayKey}_r${ri}`
    // Solo la ruta: el bucket es privado y SignedVideo firma una URL temporal al mostrarla.
    onLogsChange({ ...logsRef.current, [key]: { ...logsRef.current[key], videoEjecucion: path } })
    setUploadingVideoRi(null)
  }, [dayKey, onLogsChange])

  const setSubstitute = useCallback((ri: number, name: string, sustitucion?: Sustitucion) => {
    const trimmed = name.trim()
    setSubstitutions(prev => {
      const updated = { ...prev }
      if (trimmed) updated[ri] = trimmed; else delete updated[ri]
      return updated
    })
    const key = `ex_${dayKey}_r${ri}`
    const currentLogs = logsRef.current
    // substituteName se sigue escribiendo igual que antes: estadísticas e historial lo leen. sustitucion añade el porqué y quién lo aprueba.
    const { substituteName: _drop, sustitucion: _drop2, ...rest } = currentLogs[key] || { sets: {}, done: false }
    onLogsChange({
      ...currentLogs,
      [key]: { ...rest, ...(trimmed ? { substituteName: trimmed, ...(sustitucion ? { sustitucion: { ...sustitucion, performedName: trimmed } } : {}) } : {}) },
    })
  }, [dayKey, onLogsChange])

  const [restTimer, setRestTimer] = useState<{ secs: number; next: NextSetInfo | null } | null>(null)
  const [elapsedSecs, setElapsedSecs] = useState(0)
  const [showFinish, setShowFinish] = useState(false)
  const [saving, setSaving] = useState(false)    // guardando al terminar: evita el doble toque
  const [finished, setFinished] = useState(false) // sesión ya guardada: se enseña la pantalla de cierre
  // Fondo del modo foco: oscuro por defecto (en el gimnasio se lee mejor); el cliente puede volver al claro y se recuerda.
  const [focoOscuro, setFocoOscuro] = useState(() => { try { return localStorage.getItem('pf_foco_claro') !== '1' } catch { return true } })
  const cambiarFocoOscuro = () => setFocoOscuro(o => { try { localStorage.setItem('pf_foco_claro', o ? '1' : '0') } catch {} return !o })
  // Con el móvil apoyado entre series, la pantalla no se apaga mientras dura el entreno (se suelta al cerrar la sesión).
  useEffect(() => (finished ? undefined : mantenerPantallaEncendida()), [finished])
  // Vista Foco (una serie a la vez) o Lista (todos los ejercicios) — se recuerda la elección.
  const [view, setView] = useState<'foco' | 'lista'>(() => {
    try { return localStorage.getItem('pf_workout_view') === 'lista' ? 'lista' : 'foco' } catch { return 'foco' }
  })
  const [focusOverride, setFocusOverride] = useState<{ ri: number; si: number } | null>(null)
  // Vista de lista: la serie cuyos ajustes rápidos se ven (la que se toca); sin tocar ninguna, la siguiente que toca.
  const [filaElegida, setFilaElegida] = useState<string | null>(null)
  const toggleView = () => {
    const next = view === 'foco' ? 'lista' : 'foco'
    setView(next); setFocusOverride(null)
    try { localStorage.setItem('pf_workout_view', next) } catch { /* sin almacenamiento: no se recuerda */ }
  }
  const [calcWeight, setCalcWeight] = useState<number | null>(null)
  // Ficha del ejercicio (al tocar su nombre): técnica, lo hecho otras veces y alternativas
  const [fichaRi, setFichaRi] = useState<number | null>(null)
  const historialEjercicios = useMemo(() => fichaRi === null ? [] : historialPorEjercicio(logs, plan), [fichaRi, logs, plan])
  const [prAlert, setPrAlert] = useState<{ name: string; oneRM: number; weight: number; reps: number; deltaKg: number | null } | null>(null)
  // «Deshacer» de la última serie marcada: solo se puede deshacer la última y el aviso se va solo a los 6 s. Guarda cómo
  // estaban la fila y el registro, y qué descanso y qué récord salieron de ese marcado para quitarlos al deshacer.
  const [deshacer, setDeshacer] = useState<(PuntoDeshacer<Record<number, SetState>, TrainingLogs[string]> & {
    timer: NonNullable<typeof restTimer> | null; pr: NonNullable<typeof prAlert> | null
  }) | null>(null)
  const [deshecho, setDeshecho] = useState(false)
  const marcados = useRef(0)
  useEffect(() => {
    if (!deshacer) return
    const t = setTimeout(() => setDeshacer(cur => (cur?.id === deshacer.id ? null : cur)), 6000)
    return () => clearTimeout(t)
  }, [deshacer?.id])
  useEffect(() => {
    if (!deshecho) return
    const t = setTimeout(() => setDeshecho(false), 2500)
    return () => clearTimeout(t)
  }, [deshecho])
  const [sessionRpe, setSessionRpe] = useState<number | null>(null)
  const [sessionRpeHalf, setSessionRpeHalf] = useState(false)
  const startTime = useRef(inicio ?? Date.now())
  const setsRef = useRef(sets)
  useEffect(() => { setsRef.current = sets }, [sets])

  useEffect(() => {
    if (finished) return // la duración se congela al guardar la sesión
    const t = setInterval(() => setElapsedSecs(Math.floor((Date.now() - startTime.current) / 1000)), 1000)
    return () => clearInterval(t)
  }, [finished])

  useEffect(() => { if (pedirTerminar) setShowFinish(true) }, [pedirTerminar])

  // Series hechas / totales para la barra del entreno en curso
  useEffect(() => {
    if (!onProgreso) return
    let hechas = 0, total = 0
    Object.values(sets).forEach(ex => Object.values(ex).forEach(s => { total++; if (s.done) hechas++ }))
    onProgreso({ hechas, total })
  }, [sets, onProgreso])

  const formatElapsed = () => {
    const m = Math.floor(elapsedSecs / 60)
    const s = elapsedSecs % 60
    return `${m}:${s.toString().padStart(2, '0')}`
  }

  // Pesos de bajada que ha puesto la app (no el cliente), por ejercicio: si cambia el top set, se recalculan
  const backoffAuto = useRef<Record<number, Record<number, string>>>({})

  const commitSet = useCallback((ri: number, si: number, weight: string, reps: string) => {
    setSets(prev => ({ ...prev, [ri]: { ...prev[ri], [si]: { ...prev[ri][si], weight, reps } } }))
    const key = `ex_${dayKey}_r${ri}`
    const today = localDateKey()
    const currentLogs = logsRef.current
    const prevRir = currentLogs[key]?.sets?.[si]?.rir
    const prevVelocity = currentLogs[key]?.sets?.[si]?.velocity
    const prevTipo = currentLogs[key]?.sets?.[si]?.tipo
    onLogsChange({
      ...currentLogs,
      [key]: {
        ...currentLogs[key],
        sets: { ...(currentLogs[key]?.sets || {}), [si]: { weight, reps, ...(prevRir !== undefined ? { rir: prevRir } : {}), ...(prevVelocity !== undefined ? { velocity: prevVelocity } : {}), ...(prevTipo ? { tipo: prevTipo } : {}) } },
        done: currentLogs[key]?.done || false,
        dateDone: today,
        ...(day?.exercises[ri]?.pesoPorLado ? { porLado: true } : {}),
      }
    })
  }, [dayKey, onLogsChange, day])

  const setRir = useCallback((ri: number, si: number, rir: number) => {
    setSets(prev => ({ ...prev, [ri]: { ...prev[ri], [si]: { ...prev[ri][si], rir } } }))
    const key = `ex_${dayKey}_r${ri}`
    const currentLogs = logsRef.current
    const existingSet = currentLogs[key]?.sets?.[si] || { weight: '', reps: '' }
    onLogsChange({
      ...currentLogs,
      [key]: {
        ...currentLogs[key],
        sets: { ...(currentLogs[key]?.sets || {}), [si]: { ...existingSet, rir } },
      }
    })
  }, [dayKey, onLogsChange])

  // Primera semana guiada (lib/calibracion): mientras calibra se explica el RIR y, al acabar cada ejercicio, se pregunta cómo le resultó
  const calibrando = useMemo(() => estadoCalibracion(logs, plan, localDateKey()).activa, [logs, plan])
  const setSensacion = useCallback((ri: number, sensacion: Sensacion) => {
    const key = `ex_${dayKey}_r${ri}`
    const currentLogs = logsRef.current
    onLogsChange({ ...currentLogs, [key]: { ...currentLogs[key], sets: currentLogs[key]?.sets || {}, done: currentLogs[key]?.done || false, dateDone: currentLogs[key]?.dateDone || localDateKey(), sensacion } })
  }, [dayKey, onLogsChange])

  // Tipo de la serie (calentamiento, dropset, al fallo): se guarda al momento, como el RIR
  const setTipo = useCallback((ri: number, si: number, tipo: TipoSerie | undefined) => {
    setSets(prev => ({ ...prev, [ri]: { ...prev[ri], [si]: { ...prev[ri][si], tipo } } }))
    const key = `ex_${dayKey}_r${ri}`
    const currentLogs = logsRef.current
    const { tipo: _t, ...existingSet } = currentLogs[key]?.sets?.[si] || { weight: '', reps: '' }
    onLogsChange({
      ...currentLogs,
      [key]: {
        ...currentLogs[key],
        sets: { ...(currentLogs[key]?.sets || {}), [si]: tipo ? { ...existingSet, tipo } : existingSet },
      }
    })
  }, [dayKey, onLogsChange])

  const setVelocity = useCallback((ri: number, si: number, velocity: number | undefined) => {
    setSets(prev => ({ ...prev, [ri]: { ...prev[ri], [si]: { ...prev[ri][si], velocity } } }))
    const key = `ex_${dayKey}_r${ri}`
    const currentLogs = logsRef.current
    // En el modo foco se escribe antes de marcar HECHO: hasta entonces queda en pantalla y se guarda al marcar la serie
    // (toggleSet). Solo se escribe ya si la serie está hecha o si es editar una velocidad que ya estaba guardada.
    const yaGuardada = currentLogs[key]?.sets?.[si]?.velocity !== undefined
    if (!setsRef.current[ri]?.[si]?.done && !yaGuardada) return
    const existingSet = currentLogs[key]?.sets?.[si] || { weight: '', reps: '' }
    onLogsChange({
      ...currentLogs,
      [key]: {
        ...currentLogs[key],
        sets: { ...(currentLogs[key]?.sets || {}), [si]: velocity !== undefined ? { ...existingSet, velocity } : (({ velocity: _v, ...rest }) => rest)(existingSet) },
      }
    })
  }, [dayKey, onLogsChange])

  // Tiempo / distancia de una tirada de carrera — mismo patrón que RIR y
  // velocidad: se guarda al momento, sin esperar a marcar la serie como hecha.
  const setRunData = useCallback((ri: number, si: number, patch: { timeSec?: number; distanceM?: number; isTest?: boolean }) => {
    setSets(prev => ({ ...prev, [ri]: { ...prev[ri], [si]: { ...(prev[ri]?.[si] ?? { weight: '', reps: '1', done: false }), ...patch } } }))
    const key = `ex_${dayKey}_r${ri}`
    const currentLogs = logsRef.current
    const existingSet = currentLogs[key]?.sets?.[si] || { weight: '', reps: '1' }
    onLogsChange({
      ...currentLogs,
      [key]: {
        ...(currentLogs[key] || { done: false }),
        sets: { ...(currentLogs[key]?.sets || {}), [si]: { ...existingSet, ...patch } },
      }
    })
  }, [dayKey, onLogsChange])

  // Dolor EVA 0-10 percibido durante un ejercicio "en readaptación" — a nivel
  // de ejercicio, no de serie: lo que importa aquí es si la carga de HOY se
  // mantuvo en la ventana terapéutica, no el detalle serie a serie.
  const setExerciseEva = useCallback((ri: number, dolorEva: number) => {
    const key = `ex_${dayKey}_r${ri}`
    const currentLogs = logsRef.current
    onLogsChange({ ...currentLogs, [key]: { ...(currentLogs[key] || { sets: {}, done: false }), dolorEva } })
  }, [dayKey, onLogsChange])

  // Mejor 1RM estimado histórico para un ejercicio, a partir de un snapshot de logs
  // concreto (no del closure) — así sirve tanto para el render como para la
  // detección de récord en caliente dentro de toggleSet, con datos siempre frescos.
  const getBest1RMFromLogs = useCallback((exName: string, logsData: TrainingLogs) => {
    let best = 0
    plan.weeks.forEach((week, wi) => {
      week.days.forEach((d, di) => {
        d.exercises.forEach((planEx, ei) => {
          if (planEx.name.toLowerCase() !== exName.toLowerCase()) return
          const log = logsData[`ex_w${wi}_d${di}_r${ei}`]
          if (!log?.dateDone) return
          Object.values(log.sets || {}).forEach(s => {
            const rm = estimate1RM(parseFloat(s.weight) || 0, parseFloat(s.reps) || 0)
            if (rm > best) best = rm
          })
        })
      })
    })
    return best
  }, [plan])

  // Historial comparativo instantáneo: últimas sesiones de este ejercicio (por
  // nombre, en cualquier semana/día del plan, no solo el mismo slot) para
  // verlas sin salir de la sesión activa — un desplegable en el propio
  // ejercicio en vez de tener que ir a Progreso. Se excluye la fecha de hoy:
  // esto es "lo que ya hiciste antes", no lo que estás metiendo ahora mismo.
  const getExerciseHistory = useCallback((exName: string, limit = 4) => {
    const today = localDateKey()
    const entries: { date: string; weight: number; reps: number }[] = []
    plan.weeks.forEach((week, wi) => {
      week.days.forEach((d, di) => {
        d.exercises.forEach((planEx, ei) => {
          if (planEx.name.toLowerCase() !== exName.toLowerCase()) return
          const log = logs[`ex_w${wi}_d${di}_r${ei}`]
          if (!log?.dateDone || log.dateDone === today) return
          let bestWeight = 0, bestReps = 0
          Object.values(log.sets || {}).forEach(s => {
            const w = parseFloat(s.weight) || 0
            if (w > bestWeight) { bestWeight = w; bestReps = parseInt(s.reps) || 0 }
          })
          if (bestWeight > 0) entries.push({ date: log.dateDone, weight: bestWeight, reps: bestReps })
        })
      })
    })
    return entries.sort((a, b) => b.date.localeCompare(a.date)).slice(0, limit)
  }, [plan, logs])

  // Perfil carga-velocidad de un ejercicio (VBT) con la velocidad que el cliente apunta a mano. Solo estima en los levantamientos
  // con parámetro propio y cuando los datos pasan los criterios de calidad (lib/vbt.ts). `dateFilter` pide solo las de hoy
  // (comparación dentro de la sesión) o solo las de antes de hoy (referencia histórica) en vez de todo el historial.
  const getVelocityProfileFromLogs = useCallback((
    exName: string, logsData: TrainingLogs, dateFilter?: { only?: string; exclude?: string }
  ) => perfilVbt(exName, puntosCargaVelocidad(plan, logsData, exName, { solo: dateFilter?.only, excluir: dateFilter?.exclude })), [plan])

  // Qué serie viene después de la que se acaba de marcar — para el HUD de
  // descanso ("modo tarima"): misma serie siguiente del mismo ejercicio si
  // queda alguna, si no la primera serie sin hacer del siguiente ejercicio
  // que tenga alguna pendiente. `prevAll` es el estado de sets ANTERIOR a
  // este toggle (para los ejercicios que no son `afterRi`, que no cambian
  // en este update); `updatedExSets` es el estado YA actualizado de `afterRi`.
  const getNextSetInfo = useCallback((
    afterRi: number, afterSi: number,
    updatedExSets: Record<number, { weight: string; reps: string; done: boolean; rir?: number }>,
    prevAll: Record<number, Record<number, { weight: string; reps: string; done: boolean; rir?: number }>>,
  ): NextSetInfo | null => {
    const prevSetsFor = (rowIdx: number): Record<number, { weight?: string; reps?: string; rir?: number }> => {
      const key = `ex_${dayKey}_r${rowIdx}`
      const pattern = mismoEjercicioEnOtrasSemanas(plan.weeks, weekIdx, dayIdx, rowIdx)
      return latestPreviousLog(logsRef.current, pattern, key)?.sets || {}
    }
    const buildInfo = (rowIdx: number, setIdx: number, totalForRow: number, existing?: { weight?: string; reps?: string }): NextSetInfo => {
      const rowEx = day.exercises[rowIdx]
      const { numReps } = parseSet(rowEx.sets)
      const prevWk = prevSetsFor(rowIdx)[setIdx]
      return {
        exerciseName: rowEx.name,
        setNum: setIdx + 1,
        totalSets: totalForRow,
        weight: existing?.weight || prevWk?.weight || '',
        reps: existing?.reps || prevWk?.reps || String(numReps),
        targetLabel: showPesosSugeridos ? getTargetRangeLabel(prevWk?.weight, prevWk?.rir, plan.weeks?.[weekIdx]?.rpe, rowEx.rir) : null,
      }
    }

    const { numSets: curNumSets } = parseSet(day.exercises[afterRi].sets)
    const totalCur = Math.max(curNumSets, Object.keys(updatedExSets).length)
    if (afterSi + 1 < totalCur) {
      // La serie siguiente sin peso parte del de la que se acaba de hacer (es lo
      // normal y lo que precarga la vista de foco), no del de la última sesión.
      const next = updatedExSets[afterSi + 1]
      const carried = next?.weight || updatedExSets[afterSi]?.weight
      return buildInfo(afterRi, afterSi + 1, totalCur, { ...next, weight: carried })
    }

    for (let nextRi = afterRi + 1; nextRi < day.exercises.length; nextRi++) {
      const { numSets: ns } = parseSet(day.exercises[nextRi].sets)
      const exSetsForRow = prevAll[nextRi] || {}
      const total = Math.max(ns, Object.keys(exSetsForRow).length)
      const firstUndone = Array.from({ length: total }, (_, i) => i).find(i => !exSetsForRow[i]?.done)
      if (firstUndone !== undefined) return buildInfo(nextRi, firstUndone, total, exSetsForRow[firstUndone])
    }
    return null
  }, [day, dayKey, dayIdx, plan, weekIdx, showPesosSugeridos])

  const toggleSet = useCallback((ri: number, si: number, weight: string, reps: string) => {
    const ex = day.exercises[ri]
    const { numSets } = parseSet(ex.sets)
    const today = localDateKey()
    const prev = setsRef.current
    const wasDone = prev[ri]?.[si]?.done
    const logAntes = logsRef.current[`ex_${dayKey}_r${ri}`]
    const backoffAntes = backoffAuto.current[ri]

    // Se computa fuera de la función actualizadora de setSets: React puede
    // invocar esa función durante el render, así que no debe disparar
    // setState de otros componentes (onLogsChange -> setLogs del padre) ni
    // efectos secundarios (setRestTimer) desde dentro de ella.
    const newDone = !prev[ri]?.[si]?.done
    // En carrera por tiradas, la distancia de la tirada es la prescrita; en
    // un test de tiempo fijo la escribe el cliente (setRunData).
    const runDistance = ex.kind === 'run' && ex.run && !ex.run.durationSec ? ex.run.distanceM : undefined
    const prevSet = prev[ri]?.[si]
    const updated = { ...prev, [ri]: { ...prev[ri], [si]: { ...prevSet, weight, reps, done: newDone, distanceM: runDistance ?? prevSet?.distanceM } } }
    // Top set + back-off: al hacer el top set, las bajadas sin hacer se precargan al % de lo que se ha movido (lib/backoff)
    if (ex.backoff && si === 0 && newDone && ex.kind !== 'run') {
      const total = Math.max(numSets, Object.keys(updated[ri]).length)
      const repsPlan = (String(ex.sets || '').split(/[x×]/i)[1] || '').trim()
      updated[ri] = precargarBackoff(updated[ri], total, ex.backoff, repsPlan, backoffAuto.current[ri])
      backoffAuto.current[ri] = Object.fromEntries(Array.from({ length: total - 1 }, (_, k) => [k + 1, updated[ri][k + 1]?.weight || '']))
    }
    const totalSetsInEx = Math.max(numSets, Object.keys(updated[ri]).length); const allDone = Array.from({ length: totalSetsInEx }, (_, i) => updated[ri][i]?.done).every(Boolean)
    const key = `ex_${dayKey}_r${ri}`
    const setsData: Record<number, LogSet> = {}
    for (let i = 0; i < Math.max(numSets, Object.keys(updated[ri]).length); i++) {
      const st = updated[ri][i]
      setsData[i] = {
        weight: st?.weight || '', reps: st?.reps || '',
        ...(st?.rir !== undefined ? { rir: st.rir } : {}), ...(st?.velocity !== undefined && !(i === si && !newDone) ? { velocity: st.velocity } : {}), // una serie desmarcada no deja su velocidad en el registro (alimentaría el perfil); en pantalla se conserva por si se vuelve a marcar
       
        ...(st?.timeSec !== undefined ? { timeSec: st.timeSec } : {}), ...(st?.distanceM !== undefined ? { distanceM: st.distanceM } : {}),
        ...(st?.isTest ? { isTest: true } : {}), ...(st?.tipo ? { tipo: st.tipo } : {}),
      }
    }

    setSets(updated)
    const logDespues = { ...logsRef.current[key], sets: setsData, done: allDone, dateDone: today, ...(ex.pesoPorLado ? { porLado: true } : {}) }
    onLogsChange({ ...logsRef.current, [key]: logDespues })

    // Iniciar timer de descanso solo si no tiene hideRest (en carrera la
    // recuperación es andando una distancia, no una cuenta atrás)
    let timer: NonNullable<typeof restTimer> | null = null
    if (newDone && !ex.hideRest && ex.kind !== 'run') {
      const restSecs = ex.restSets ?? (ex.isMain ? (plan.restMain || 180) : (plan.restAcc || 90))
      timer = { secs: restSecs, next: getNextSetInfo(ri, si, updated[ri], prev) }
      setRestTimer(timer)
    }
    let pr: NonNullable<typeof prAlert> | null = null

    // Detección de récord en tiempo real (1RM estimado) — solo al marcar
    // la serie como hecha, no al desmarcarla.
    if (!wasDone) {
      const rm = estimate1RM(parseFloat(weight) || 0, parseInt(reps) || 0)
      const prevBest = getBest1RMFromLogs(ex.name, logsRef.current)
      if (rm > 0 && rm > prevBest) {
        pr = {
          name: ex.name,
          oneRM: Math.round(rm * 10) / 10,
          weight: parseFloat(weight) || 0,
          reps: parseInt(reps) || 0,
          deltaKg: prevBest > 0 ? Math.round((rm - prevBest) * 10) / 10 : null,
        }
        setPrAlert(pr)
        setTimeout(() => setPrAlert(null), 3800)
      }
    }

    // Solo se ofrece deshacer al marcar; desmarcar ya es el gesto contrario
    setDeshecho(false)
    setDeshacer(newDone ? { id: ++marcados.current, ri, si, filaAntes: prev[ri], filaDespues: updated[ri], logAntes, logDespues, backoffAntes, timer, pr } : null)
  }, [day, dayKey, onLogsChange, plan, getBest1RMFromLogs, getNextSetInfo])

  // Devuelve la serie recién marcada a como estaba: fila de series, registro guardado, bajadas del top set, descanso y
  // récord que salieron de ese marcado. Si en medio se tocó algo de ese ejercicio, no se deshace (el aviso ya se habrá ido).
  const deshacerUltima = useCallback(() => {
    const p = deshacer
    if (!p) return
    setDeshacer(null)
    const key = `ex_${dayKey}_r${p.ri}`
    if (!sigueVigente(p, setsRef.current[p.ri], logsRef.current[key])) return
    setSets(prev => restaurarFila(prev, p))
    onLogsChange(restaurarLog(logsRef.current, key, p, { sets: {}, done: false }))
    if (p.backoffAntes === undefined) delete backoffAuto.current[p.ri]; else backoffAuto.current[p.ri] = p.backoffAntes
    setRestTimer(cur => (cur === p.timer ? null : cur))
    setPrAlert(cur => (cur === p.pr ? null : cur))
    setDeshecho(true)
  }, [deshacer, dayKey, onLogsChange])

  const addSet = (ri: number) => {
    const { numReps } = parseSet(day.exercises[ri].sets)
    setSets(prev => {
      const exSets = prev[ri] || {}
      const nextIdx = Object.keys(exSets).length
      const last = exSets[nextIdx - 1]
      return { ...prev, [ri]: { ...exSets, [nextIdx]: { weight: last?.weight || '', reps: last?.reps || String(numReps), done: false } } }
    })
  }

  const totalExs = day?.exercises.length || 0
  const doneExs = day?.exercises.filter((ex, ri) => {
    const { numSets } = parseSet(ex.sets)
    return Array.from({ length: numSets }, (_, si) => sets[ri]?.[si]?.done).every(Boolean)
  }).length || 0
  const pct = totalExs ? Math.round((doneExs / totalExs) * 100) : 0
  const totalVolume = Object.entries(sets).reduce((acc, [ri, exSets]) =>
    acc + volumenSeries(Object.values(exSets).filter(s => s.done), day?.exercises[+ri]?.pesoPorLado), 0)
  const totalSetsDone = Object.values(sets).reduce((acc, exSets) => acc + Object.values(exSets).filter(s => s.done).length, 0)

  // Promedio de RIR de la sesión — útil como indicador de fatiga
  const allRirs = Object.values(sets).flatMap(exSets => Object.values(exSets).filter(s => s.done && s.rir !== undefined).map(s => s.rir as number))
  const avgRir = allRirs.length ? Math.round((allRirs.reduce((a, b) => a + b, 0) / allRirs.length) * 10) / 10 : null

  // Mismo ejercicio en otras semanas = mismo día de la semana (dayIdx) y mismo nombre en el plan, aunque la
  // posición haya cambiado (filas nuevas, como las series de bajada). `.includes('_r{ri}')` hacía falsos positivos:
  // "_r1" también casaba con "_r10", "_r11"... y con el mismo ri en OTRO día del plan.
  const samePlaceInPlan = (ri: number) => mismoEjercicioEnOtrasSemanas(plan.weeks, weekIdx, dayIdx, ri)

  const isNewRecord = (ri: number) => {
    const currentBest = Math.max(0, ...Object.values(sets[ri] || {}).map(s => parseFloat(s.weight || '0')))
    const key = `ex_${dayKey}_r${ri}`
    const pattern = samePlaceInPlan(ri)
    // Excluye la entrada de la sesión actual: se va escribiendo en vivo en `logs`
    // a medida que se marcan series, y si no se excluye, el propio peso recién
    // metido "compite contra sí mismo" e impide que se detecte el récord.
    const allPrevBest = Object.entries(logs)
      .filter(([k]) => pattern.test(k) && k !== key)
      .flatMap(([, log]) => Object.values(log.sets || {}).map((s: any) => parseFloat(s.weight || '0')))
    return currentBest > 0 && currentBest > Math.max(0, ...allPrevBest)
  }

  // Récords batidos en esta sesión — para el resumen de fin de entreno
  const newRecords = (day?.exercises || [])
    .map((ex, ri) => ({
      name: ex.name,
      best: Math.max(0, ...Object.values(sets[ri] || {}).map(s => parseFloat(s.weight || '0'))),
      isRecord: isNewRecord(ri),
    }))
    .filter(r => r.isRecord)

  const getPrevSets = (ri: number) => {
    const key = `ex_${dayKey}_r${ri}`
    const pattern = samePlaceInPlan(ri)
    return latestPreviousLog(logs, pattern, key)?.sets || {}
  }

  // Densidad de la sesión: kg/min en vivo, más el tonelaje frente a la sesión
  // equivalente de la semana pasada cuando hay con qué compararlo — ver subir
  // el número set a set (0t → 12.4t) es el mismo refuerzo psicológico que un
  // contador de tonelaje en vivo en TrainHeroic/Whoop, pero con una
  // referencia real detrás en vez de una barra que sube porque sí.
  const prevSessionVolume = (day?.exercises || []).reduce((acc, _, ri) => {
    const prevSets = getPrevSets(ri)
    return acc + volumenSeries(Object.values(prevSets), day.exercises[ri]?.pesoPorLado)
  }, 0)
  const densityRate = elapsedSecs >= 30 && totalVolume > 0 ? Math.round(totalVolume / (elapsedSecs / 60)) : 0
  const densityPct = prevSessionVolume > 0 ? Math.min(100, Math.round((totalVolume / prevSessionVolume) * 100)) : null

  // Mejor 1RM estimado histórico para un ejercicio (para programación por %1RM)
  // Para los % del plan manda la marca de referencia: el último test de RM o la que puso el entrenador; sin ellas, el
  // mejor 1RM estimado (lib/marcaRM)
  const marcaDe = (exName: string) => marcaDeReferencia(exName, plan, logs)
  const pesoObjetivo = (ri: number) => {
    const ex = day.exercises[ri]
    if (!ex || parsePercentWeight(ex.weight) === null) return null
    const m = marcaDe(ex.name)
    return m ? resolveWeightFromPercent(ex.weight, m.kg) : null
  }

  // Progresión automática (lib/progresionAuto): el objetivo de hoy de cada ejercicio, si su entrenador la usa para el
  // cliente (una regla "solo para ti" no se le enseña). Desde el panel del entrenador se ve todo.
  const hoyProg = localDateKey()
  const objetivoProgresion = (ri: number) => {
    const ex = day.exercises[ri]
    if (!ex) return null
    const o = objetivoDe(plan, logs, substitutions[ri] ? { ...ex, name: substitutions[ri]! } : ex, hoyProg)
    return o && (o.modo !== 'guia' || trainerMode) ? o : null
  }

  // Perfil carga-velocidad histórico para un ejercicio (VBT)
  const getVelocityProfile = (exName: string) => getVelocityProfileFromLogs(exName, logs)

  if (!day) return null

  const allComplete = pct === 100

  const streak = streakDays(logs, new Date(), true)

  const incompleteExercises = day.exercises.map((ex, ri) => {
    const { numSets } = parseSet(ex.sets)
    const done = Array.from({ length: numSets }, (_, si) => sets[ri]?.[si]?.done).filter(Boolean).length
    return { name: ex.name, done, total: numSets }
  }).filter(e => e.done < e.total)

  const onPickReaction = (emoji: string) => {
    setReactionEmoji(emoji)
    setShowReactionComment(true)
    // Con 🤕 vamos directos a la zona — el emoji ya nos dice que es molestia,
    // no agujetas normales, así que no hace falta el clasificador que sí usa
    // el check-in diario (ahí "agujetas" es ambiguo)
    if (emoji !== MOLESTIA_EMOJI) setMolestiaZona(null)
  }

  // Compartir el entreno como imagen (tarjeta dibujada en el momento); si algo falla, como texto por WhatsApp
  const shareAchievement = async () => {
    const datos = {
      titulo: day.title, fecha: new Date(), duracion: formatElapsed(), volumen: totalVolume, series: totalSetsDone,
      ejercicios: day.exercises.map((ex, ri) => ({ name: substitutions[ri] || ex.name, sets: Object.values(sets[ri] || {}) })),
      records: newRecords.map(r => ({ name: r.name, best: r.best })),
    }
    try {
      const { compartirTarjeta } = await import('../../lib/tarjetaEntreno')
      await compartirTarjeta(datos)
    } catch {
      const { textoTarjeta } = await import('../../lib/tarjetaEntreno').catch(() => ({ textoTarjeta: null }))
      if (textoTarjeta) window.open(`https://wa.me/?text=${encodeURIComponent(textoTarjeta(datos))}`, '_blank')
    }
  }

  const confirmFinish = async () => {
    if (saving) return
    setSaving(true)
    try {
    // Un solo aviso al entrenador: de récord si ha batido alguno (aunque no lo haya hecho todo); si no, el de sesión completada
    const aviso = trainerId && !trainerMode ? avisoFinSesion({ nombre: nombreCliente, dia: day.title, completa: allComplete, records: newRecords }) : null
    if (aviso && trainerId) sendPush({ trainerId }, aviso.titulo, aviso.cuerpo, { tipo: newRecords.length ? 'record' : 'sesion' })
    if (reactionEmoji) {
      const today = localDateKey()
      if (isDemoClientId(plan.clientId)) {
        DEMO_REACTIONS_MAP[plan.clientId] = [
          { date: today, emoji: reactionEmoji, comment: reactionComment.trim() || null },
          ...(DEMO_REACTIONS_MAP[plan.clientId] || []).filter(r => r.date !== today),
        ]
      } else {
        await supabase.from('session_reactions').insert({
          clientId: plan.clientId, dayTitle: day.title, date: today,
          emoji: reactionEmoji, comment: reactionComment.trim() || null,
        })
      }
    }
    // 🤕 con zona elegida -> queda como registro real de dolor, no solo como
    // reacción de la sesión — para que salga en Progreso > Dolor y en la
    // Bandeja igual que el del check-in diario.
    if (reactionEmoji === MOLESTIA_EMOJI && molestiaZona) {
      await addPainEntry(molestiaZona, 6, reactionComment.trim() || undefined, undefined, 'articular')
    }
    // Carga interna (sRPE de Foster: minutos × RPE) — solo si el cliente puso
    // un RPE global. Alimenta el ACWR de carga interna, complementario al de
    // tonelaje (esencial para quien combina gimnasio con pista/campo).
    if (sessionRpe !== null && trainerId && !plan.clientId.startsWith('demo-client-')) {
      const today = localDateKey()
      const durationMin = Math.max(1, Math.round(elapsedSecs / 60))
      await supabase.from('session_load').insert({
        client_id: plan.clientId, trainer_id: trainerId, date: today,
        duration_min: durationMin, rpe: sessionRpe, load_au: durationMin * sessionRpe,
      })
    }
    if (!allComplete) {
      // El cliente decidió parar aquí a propósito (se acabó el tiempo, el
      // material estaba ocupado, etc.) — sin esto, el panel seguía
      // ofreciendo "Continuar" como si la sesión siguiera a medias, aunque el
      // cliente ya la había dado por terminada. done:false a propósito — ver
      // comentario en el tipo ExerciseLog.
      onLogsChange({ ...logsRef.current, [`finished_${dayKey}`]: { sets: {}, done: false, sessionFinished: true } })
    }
    setShowFinish(false)
    setFinished(true)
    } finally {
      setSaving(false)
    }
  }

  if (finished) {
    return (
      <FinishedScreen title={day.title} trainerMode={trainerMode} clientName={clientName} elapsedLabel={formatElapsed()}
        totalVolume={totalVolume} newRecords={newRecords} streak={streak} onContinue={onFinish} onShare={trainerMode ? undefined : shareAchievement}
        semanaCompleta={(() => { const s = semanaResumen(plan, logs, weekIdx); return s.previstas > 0 && s.hechas >= s.previstas })()}
        semanasSeguidas={semanasCompletasSeguidas(plan, logs, weekIdx)} clientId={plan.clientId} />
    )
  }

  // "¿No puedes hacerlo?": lo comparten la vista de lista y la de foco. El cliente dice por qué (material ocupado, le
  // molesta, no lo entiende) y se le propone lo que su entrenador dejó aprobado; el cambio queda en el registro de esa
  // sesión, nunca en el plan, y el entrenador lo ve en su cola.
  const renderSubstitution = (ri: number, ex: DayPlan['exercises'][number]) => (
    <ExerciseSubstitution
      exercise={ex}
      substitutionName={substitutions[ri]}
      library={libraryNames}
      libraryMap={libraryMuscleMap}
      zonaSugerida={guessZonaForExercise(ex.name, libraryMuscleMap)}
      asked={!!logs[`ex_${dayKey}_r${ri}`]?.duda}
      onSubstitute={(opcion, reason, extra, enAdelante) => {
        setSubstitute(ri, opcion.name, construirSustitucion({
          ex, performedName: opcion.name, performedExerciseId: opcion.exerciseId, reason, origen: opcion.origen,
          zona: extra?.zona, intensidad: extra?.intensidad, fecha: localDateKey(), enAdelante,
        }))
        if (extra) addPainEntry(extra.zona, extra.intensidad, `Sustituido "${ex.name}" por molestia en la sesión`, undefined, 'articular')
      }}
      onRevert={() => setSubstitute(ri, '')}
      onPain={(zona, intensidad) => addPainEntry(zona, intensidad, `Molestia en "${ex.name}" durante la sesión`, undefined, 'articular')}
      onAsk={() => {
        const key = `ex_${dayKey}_r${ri}`
        const current = logsRef.current
        onLogsChange({ ...current, [key]: { ...(current[key] ?? { sets: {}, done: false }), duda: new Date().toISOString() } })
      }}
    />
  )

  // Serie que toca ahora: la primera sin hacer; si está todo hecho, la última.
  const autoPos = (() => {
    for (let ri = 0; ri < day.exercises.length; ri++) {
      const exSets = sets[ri] || {}
      const total = Math.max(parseSet(day.exercises[ri].sets).numSets, Object.keys(exSets).length)
      for (let si = 0; si < total; si++) if (!exSets[si]?.done) return { ri, si }
    }
    const last = day.exercises.length - 1
    const total = Math.max(parseSet(day.exercises[last].sets).numSets, Object.keys(sets[last] || {}).length)
    return { ri: last, si: Math.max(0, total - 1) }
  })()
  const pos = focusOverride && day.exercises[focusOverride.ri] ? focusOverride : autoPos
  const filaActiva = filaElegida ?? `${autoPos.ri}-${autoPos.si}`

  const renderRun = (ri: number) => {
    const ex = day.exercises[ri]
    const exSets = sets[ri] || {}
    if (ex.kind === 'libre') return <SesionLibre texto={ex.comment} hecha={!!exSets[0]?.done} onToggle={() => toggleSet(ri, 0, '', '1')} grande />
    return ex.run ? (
      <RunSets run={ex.run} totalSets={Math.max(parseSet(ex.sets).numSets, Object.keys(exSets).length)} sets={exSets}
        prevSets={getPrevSets(ri)} onSetData={(si, patch) => setRunData(ri, si, patch)} onToggle={si => toggleSet(ri, si, '', '1')} />
    ) : null
  }

  // Lo avanzado de un ejercicio, para el "Más" de la vista de foco.
  const renderMore = (ri: number) => {
    const ex = day.exercises[ri]
    const history = getExerciseHistory(ex.name)
    const restSecs = ex.restSets ?? (ex.isMain ? (plan.restMain || 180) : (plan.restAcc || 90))
    const marca = parsePercentWeight(ex.weight) !== null ? marcaDe(ex.name) : null
    const pctTarget = pesoObjetivo(ri)
    const vProfile = tracksVelocity(ex) ? getVelocityProfile(ex.name) : null
    return (
      <div className="space-y-3">
        <div className="mx-4 bg-bg-alt/50 border border-border rounded-xl p-3">
          <p className="text-[11px] font-bold uppercase tracking-wider text-muted mb-2">Últimas sesiones</p>
          {history.length === 0 ? <p className="text-xs text-muted">Sin historial previo para este ejercicio</p> : (
            <div className="space-y-1.5">
              {history.map((h, i) => {
                const older = history[i + 1]
                const delta = older ? Math.round((h.weight - older.weight) * 10) / 10 : null
                return (
                  <div key={h.date} className="flex items-center gap-2 text-xs">
                    <span className="text-muted w-14 flex-shrink-0">{new Date(h.date + 'T00:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}</span>
                    <span className="font-semibold flex-1">{kg(h.weight)}kg × {h.reps}</span>
                    {delta !== null && delta !== 0 && <span className={`font-bold ${delta > 0 ? 'text-ok' : 'text-warn'}`}>{delta > 0 ? '▲' : '▼'} {Math.abs(delta)}kg</span>}
                  </div>
                )
              })}
            </div>
          )}
        </div>
        {(pctTarget || vProfile?.oneRM || !(ex.hideRest || ex.kind === 'run')) && (
          <div className="mx-4 text-xs text-muted space-y-1">
            {pctTarget && marca && <p className="text-accent font-semibold">{ex.weight} ≈ {pctTarget}kg ({textoOrigen(marca)})</p>}
            {vProfile?.oneRM && <p style={{ color: 'var(--color-accent)' }} className="font-semibold">⚡ 1RM estimado por tu velocidad (orientativo): ~{vProfile.oneRM}kg</p>}
            {!(ex.hideRest || ex.kind === 'run') && <p>Descanso: {Math.floor(restSecs / 60) > 0 ? `${Math.floor(restSecs / 60)}min ` : ''}{restSecs % 60 > 0 ? `${restSecs % 60}s` : ''}</p>}
          </div>
        )}
        {renderSubstitution(ri, ex)}
        {ex.enReadaptacion && <ExerciseEvaTracker eva={logs[`ex_${dayKey}_r${ri}`]?.dolorEva} onSetEva={(v) => setExerciseEva(ri, v)} />}
        {ex.requiresVideo && (
          <RequiredVideoUpload trainerMode={trainerMode} videoUploaded={logs[`ex_${dayKey}_r${ri}`]?.videoEjecucion}
            uploading={uploadingVideoRi === ri} onUpload={(f) => uploadExerciseVideo(ri, f)} />
        )}
        {trainerId && !trainerMode && <div className="px-4 flex flex-wrap items-center gap-2"><VideoFeedbackButton exerciseName={ex.name} clientId={plan.clientId} trainerId={trainerId} />{tecnicaParaCliente(plan, ex.name) && <AnalizarMiSerie ejercicio={ex.name} />}</div>}
        {ex.tempo && <TempoWidget tempo={ex.tempo} />}
      </div>
    )
  }

  const warmupBlock = (day.warmupExercises?.length || 0) > 0 ? (
    <div className="bg-accent/5 border-b border-accent/20 px-4 py-3">
      <p className="text-xs font-bold text-accent uppercase tracking-wider mb-2">Calentamiento</p>
      <div className="flex gap-2 overflow-x-auto pb-1">
        {(day.warmupExercises || []).map((w, i) => (
          <div key={i} className="flex-shrink-0 bg-card border border-accent/20 rounded-xl px-3 py-2 text-xs">
            <p className="font-semibold text-ink">{w.name}</p>
            {w.sets && <p className="text-muted">{w.sets}{w.weight ? ` · ${w.weight}` : ''}</p>}
          </div>
        ))}
      </div>
    </div>
  ) : null
  const notaAntes = trainerMode ? null : <div className="p-3 border-b border-border"><NotaAntes clientId={plan.clientId} dia={day.title} /></div>
  const topExtras = notaAntes || warmupBlock || dayTests.length > 0 ? (
    <div>{notaAntes}{warmupBlock}<DayTestsCard tests={dayTests} resultadosHoy={testResultadosHoy} onSubmit={submitTestResult} /></div>
  ) : undefined

  return (
    <div className={`fixed inset-0 z-40 bg-bg flex flex-col overflow-hidden ${focoOscuro ? 'pf-foco-oscuro' : ''}`}
      style={{ paddingTop: 'env(safe-area-inset-top, 0px)', paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}>
      {restTimer && <RestTimer seconds={restTimer.secs} next={restTimer.next} onDone={() => setRestTimer(null)} onSkip={() => setRestTimer(null)} />}
      {calcWeight !== null && <CalculadoraDiscos pesoObjetivo={calcWeight} onClose={() => setCalcWeight(null)} />}
      {(() => {
        const ex = fichaRi !== null ? day.exercises[fichaRi] : null
        return (
          <FichaEjercicio ex={ex ?? null} open={!!ex} onClose={() => setFichaRi(null)} trainerId={trainerId}
            historial={ex ? historialEjercicios.find(h => h.name.toLowerCase() === ex.name.trim().toLowerCase()) ?? null : null}
            grupo={ex ? ((g => g === 'Otros' ? undefined : g)(getMuscleGroup(ex.name, libraryMuscleMap))) : undefined}
            restSecs={ex ? ex.restSets ?? (ex.isMain ? (plan.restMain || 180) : (plan.restAcc || 90)) : undefined} />
        )
      })()}
      <AvisoDeshacer deshecho={deshecho} onDeshacer={deshacerUltima}
        serie={deshacer && sigueVigente(deshacer, sets[deshacer.ri], logs[`ex_${dayKey}_r${deshacer.ri}`])
          ? { id: deshacer.id, nombre: day.exercises[deshacer.ri]?.name ?? 'ejercicio', numero: deshacer.si + 1 } : null} />
      {prAlert && <PrAlert exerciseName={prAlert.name} oneRM={prAlert.oneRM} weight={prAlert.weight} reps={prAlert.reps} deltaKg={prAlert.deltaKg} />}

      {view === 'foco' ? (
        <FocusWorkout
          title={day.title} clientName={clientName} elapsedLabel={formatElapsed()} pct={pct}
          exercises={day.exercises} sets={sets} prevSets={getPrevSets} weekRpe={plan.weeks?.[weekIdx]?.rpe} showTarget={showPesosSugeridos}
          ri={pos.ri} si={pos.si} allComplete={allComplete}
          substitutionName={(ri) => substitutions[ri]} isRecord={isNewRecord} pesoObjetivo={pesoObjetivo} objetivoProgresion={objetivoProgresion}
          onSelect={(ri, si) => setFocusOverride({ ri, si })}
          onBack={() => onBack ? onBack() : setShowFinish(true)} onFinishClick={() => setShowFinish(true)} onToggleView={toggleView}
          onCommit={commitSet}
          onToggle={(ri, si, w, r) => { toggleSet(ri, si, w, r); setFocusOverride(null) }}
          onSetRir={setRir} onSetTipo={setTipo} onSetVelocity={setVelocity} onAddSet={addSet} onOpenCalc={(w) => setCalcWeight(parseFloat(w) || 0)}
          renderMore={renderMore} renderRun={renderRun} topExtras={topExtras} onOpenFicha={setFichaRi}
          cooldown={(day.cooldownExercises?.length || 0) > 0 ? <VueltaCalma ejercicios={day.cooldownExercises} /> : undefined}
          oscuro={focoOscuro} onToggleOscuro={cambiarFocoOscuro}
          calibrando={calibrando} sensacionDe={(ri) => logs[`ex_${dayKey}_r${ri}`]?.sensacion} onSensacion={setSensacion}
        />
      ) : (
      // La lista lleva el mismo fondo (oscuro o claro) que la vista de foco
      <div className={`flex-1 flex flex-col min-h-0 bg-bg text-ink ${focoOscuro ? 'dark' : ''}`}>
      <WorkoutHeader
        title={day.title}
        clientName={clientName}
        onBack={() => onBack ? onBack() : setShowFinish(true)}
        onFinishClick={() => setShowFinish(true)}
        elapsedLabel={formatElapsed()}
        allComplete={allComplete}
        totalVolume={totalVolume}
        totalSetsDone={totalSetsDone}
        avgRir={avgRir}
        doneExs={doneExs}
        totalExs={totalExs}
        pct={pct}
        densityRate={densityRate}
        densityPct={densityPct}
        prevSessionVolume={prevSessionVolume}
        onToggleView={toggleView}
        oscuro={focoOscuro}
        onToggleOscuro={cambiarFocoOscuro}
      />

      {!trainerMode && <div className="px-4 pt-2"><NotaAntes clientId={plan.clientId} dia={day.title} /></div>}

      {/* Calentamiento si existe */}
      {(day.warmupExercises?.length || 0) > 0 && (
        <div className="bg-accent/5 border-b border-accent/20 px-4 py-3">
          <p className="text-xs font-bold text-accent uppercase tracking-wider mb-2 flex items-center gap-1.5">
            <Flame className="w-3.5 h-3.5" /> Calentamiento
          </p>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {(day.warmupExercises || []).map((ex, i) => (
              <div key={i} className="flex-shrink-0 bg-card border border-accent/20 rounded-xl px-3 py-2 text-xs">
                <p className="font-semibold text-ink">{ex.name}</p>
                {ex.sets && <p className="text-muted">{resumenSeries(ex)}{ex.weight ? ` · ${ex.weight}` : ''}</p>}
              </div>
            ))}
          </div>
        </div>
      )}

      <DayTestsCard tests={dayTests} resultadosHoy={testResultadosHoy} onSubmit={submitTestResult} />

      {/* Ejercicios */}
      <div className="flex-1 overflow-y-auto" style={{ WebkitOverflowScrolling: "touch", overscrollBehavior: "contain" }}>
        {day.exercises.map((ex, ri) => {
          const { numSets, numReps } = parseSet(ex.sets)
          const exSets = sets[ri] || {}
          const totalExSets = Math.max(numSets, Object.keys(exSets).length)
          const allDone = Array.from({ length: totalExSets }, (_, si) => exSets[si]?.done).every(Boolean)
          const record = isNewRecord(ri)
          const prevSets = getPrevSets(ri)
          const restSecs = ex.restSets ?? (ex.isMain ? (plan.restMain || 180) : (plan.restAcc || 90))
          const hideRest = ex.hideRest || ex.kind === 'run'
          const restMin = Math.floor(restSecs / 60)
          const restSecR = restSecs % 60
          // Lo que pide el plan por serie: las reps de "4x6-8" y, si lo hay, el RIR objetivo ("6-8 @2")
          const repsPlan = (String(ex.sets || '').split(/[x×]/i)[1] || '').trim() || String(numReps)
          const planSerie = `${repsPlan}${ex.rir !== undefined && ex.rir !== null && String(ex.rir) !== '' ? ` @${ex.rir}` : ''}`

          // Primera serie A LA MISMA CARGA con velocidad registrada hoy — referencia
          // para el % de pérdida de velocidad (autorregulación VBT). Se compara
          // contra el mismo peso, no contra la primera serie de la sesión sin más:
          // en un esquema de rampa (series de aproximación a menor peso) la
          // velocidad cae al subir de carga, y eso no es fatiga — mezclarlo daría
          // un % de "pérdida" que en realidad es solo el efecto de mover más peso.
          const firstVelocityAtWeight = (weight: string) => {
            const si0 = Object.keys(exSets).map(Number).sort((a, b) => a - b)
              .find(si => exSets[si]?.done && exSets[si]?.velocity !== undefined && exSets[si]?.weight === weight)
            return si0 !== undefined ? exSets[si0].velocity : undefined
          }
          const velocityProfile = tracksVelocity(ex) ? getVelocityProfile(ex.name) : null
          // Autorregulación VBT: 1RM por velocidad de HOY (con lo que ya lleva
          // hecho en esta sesión) frente al mejor 1RM por velocidad de sesiones
          // anteriores — si el SNC no responde igual hoy, sugiere ajustar el
          // peso de las series que quedan en vez de forzar la carga prescrita.
          const todayVelocityProfile = tracksVelocity(ex) ? getVelocityProfileFromLogs(ex.name, logs, { only: todayDate }) : null
          const historicalVelocityProfile = tracksVelocity(ex) ? getVelocityProfileFromLogs(ex.name, logs, { exclude: todayDate }) : null
          const vbtSuggestion = showPesosSugeridos ? getVbtSuggestedWeightChange(
            todayVelocityProfile?.oneRM ?? null,
            historicalVelocityProfile?.oneRM ?? null,
            parseFloat(ex.weight) || undefined
          ) : null

          return (
            <div key={ri} className="border-b border-border/60 pb-1">
              <div className="flex items-center gap-2.5 px-4 pt-3 pb-1">
                <MiniaturaEjercicio ex={ex} tam="sm" pictograma />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <button type="button" onClick={() => setFichaRi(ri)} aria-label={`Ficha de ${ex.name}`}
                      className={`font-semibold text-[15px] leading-tight truncate text-left hover:underline underline-offset-2 ${substitutions[ri] ? 'line-through text-muted' : allDone ? 'text-ok' : 'text-ink'}`}>{ex.name}</button>
                    {record && <Trophy className="w-3.5 h-3.5 text-warn flex-shrink-0" />}
                  </div>
                  {substitutions[ri] && (
                    <p className="text-xs font-bold text-warn flex items-center gap-1 mt-0.5">
                      <Repeat className="w-3 h-3 flex-shrink-0" /> {substitutions[ri]}
                    </p>
                  )}
                  {ex.testRM && <p className="text-[11px] text-accent font-bold mt-0.5">🎯 Test de RM · tu mejor serie de hoy será tu nueva marca</p>}
                  {parsePercentWeight(ex.weight) !== null && (() => {
                    const marca = marcaDe(ex.name)
                    const target = marca ? resolveWeightFromPercent(ex.weight, marca.kg) : null
                    return target && marca ? (
                      <p className="text-[11px] text-accent font-semibold mt-0.5">{ex.weight} ≈ {target}kg ({textoOrigen(marca)})</p>
                    ) : (
                      <p className="text-[11px] text-muted mt-0.5">{ex.weight} — registra más series para calcular el peso</p>
                    )
                  })()}
                  {velocityProfile?.oneRM && (
                    <p className="text-[11px] font-semibold mt-0.5" style={{ color: 'var(--color-accent)' }}>
                      ⚡ 1RM estimado por tu velocidad (orientativo): ~{velocityProfile.oneRM}kg
                    </p>
                  )}
                  {vbtSuggestion && (
                    <p className="text-[11px] font-bold mt-0.5" style={{ color: vbtSuggestion.color }} title="Compara el 1RM estimado por velocidad de hoy con tu referencia de sesiones anteriores. Es orientativo: depende de cómo hayas medido la velocidad.">
                      🎯 {vbtSuggestion.label}
                    </p>
                  )}
                </div>
                <button onClick={() => setExpandedHistory(expandedHistory === ri ? null : ri)}
                  className="p-2 -m-1 flex-shrink-0 text-muted hover:text-accent transition-colors" aria-label={`Más de ${ex.name}`} aria-expanded={expandedHistory === ri}>
                  <MoreHorizontal className="w-5 h-5" />
                </button>
              </div>

              {/* El «…» del ejercicio: historial, cambiarlo y pedir feedback, para que la lista quede limpia */}
              {expandedHistory === ri && (() => {
                const history = getExerciseHistory(ex.name)
                return (
                  <div className="mx-4 mb-3 bg-bg-alt/50 border border-border rounded-xl p-3">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-muted mb-2">Últimas sesiones</p>
                    {history.length === 0 ? (
                      <p className="text-xs text-muted">Sin historial previo para este ejercicio</p>
                    ) : (
                      <div className="space-y-1.5">
                        {history.map((h, i) => {
                          const older = history[i + 1]
                          const delta = older ? Math.round((h.weight - older.weight) * 10) / 10 : null
                          return (
                            <div key={h.date} className="flex items-center gap-2 text-xs">
                              <span className="text-muted w-14 flex-shrink-0">
                                {new Date(h.date + 'T00:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}
                              </span>
                              <span className="font-semibold flex-1">{kg(h.weight)}kg × {h.reps}</span>
                              {delta !== null && delta !== 0 && (
                                <span className={`font-bold ${delta > 0 ? 'text-ok' : 'text-warn'}`}>
                                  {delta > 0 ? '▲' : '▼'} {Math.abs(delta)}kg
                                </span>
                              )}
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )
              })()}

              {ex.comment && ex.kind !== 'libre' && <p className="mx-4 mb-1 text-[11px] text-muted italic leading-snug">"{ex.comment}"</p>}

              {/* Sustituir ejercicio — ej. el material previsto está ocupado. En el «…», salvo si ya lo cambió o preguntó */}
              {(expandedHistory === ri || substitutions[ri] || logs[`ex_${dayKey}_r${ri}`]?.duda) && renderSubstitution(ri, ex)}

              {/* Dolor EVA 0-10 en ejercicios terapéuticos/de readaptación — en
                  fisioterapia deportiva moderna no se busca "cero dolor" sino
                  dolor tolerable (≤3-4/10) que no empeore a las 24h, así que
                  el color no penaliza cualquier dolor, solo el que se sale de
                  esa ventana. */}
              {ex.enReadaptacion && (
                <ExerciseEvaTracker eva={logs[`ex_${dayKey}_r${ri}`]?.dolorEva} onSetEva={(v) => setExerciseEva(ri, v)} />
              )}

              {/* Vídeo de ejecución requerido por el entrenador para este ejercicio —
                  se sube y queda adjunto de inmediato al registro, sin pasar por
                  el ciclo de petición/respuesta del feedback asíncrono de abajo */}
              {ex.requiresVideo && (
                <RequiredVideoUpload
                  trainerMode={trainerMode}
                  videoUploaded={logs[`ex_${dayKey}_r${ri}`]?.videoEjecucion}
                  uploading={uploadingVideoRi === ri}
                  onUpload={(f) => uploadExerciseVideo(ri, f)}
                />
              )}

              {/* Vídeo-feedback asíncrono — pedirle al entrenador que revise una
                  ejecución; no aplica cuando es el propio entrenador quien graba */}
              {trainerId && !trainerMode && expandedHistory === ri && (
                <div className="px-4 mb-3 flex flex-wrap items-center gap-2">
                  <VideoFeedbackButton exerciseName={ex.name} clientId={plan.clientId} trainerId={trainerId} />
                  {tecnicaParaCliente(plan, ex.name) && <AnalizarMiSerie ejercicio={ex.name} />}
                </div>
              )}

              {ex.kind !== 'run' && ex.kind !== 'libre' && ayudaPeso(ex) && <p className="px-4 mb-2 text-[11px] text-muted">⚖️ {ayudaPeso(ex)}</p>}
              {ex.kind !== 'run' && ex.kind !== 'libre' && <ResumenEjercicio hoy={exSets} antes={prevSets} porLado={ex.pesoPorLado} />}

              {/* Marcador de tempo/cadencia — solo si el entrenador lo fijó. El RIR objetivo ya va en la columna Plan */}
              {ex.tempo && <TempoWidget tempo={ex.tempo} />}

              {ex.kind === 'libre' ? (
                <SesionLibre texto={ex.comment} hecha={!!exSets[0]?.done} onToggle={() => toggleSet(ri, 0, '', '1')} />
              ) : ex.kind === 'run' && ex.run ? (
                <RunSets
                  run={ex.run}
                  totalSets={totalExSets}
                  sets={exSets}
                  prevSets={prevSets}
                  onSetData={(si, patch) => setRunData(ri, si, patch)}
                  onToggle={si => toggleSet(ri, si, '', '1')}
                />
              ) : (<>
              {/* Cabecera tabla */}
              <div className="grid grid-cols-[28px_1fr_72px_56px_36px] gap-1.5 px-3 pb-0.5">
                {['Set', 'Plan', unidadPeso(ex).corta, 'Reps'].map(t => <p key={t} className="text-[11px] uppercase text-muted font-bold tracking-wider text-center">{t}</p>)}
                <div />
              </div>

              {Array.from({ length: totalExSets }, (_, si) => {
                const s = exSets[si] || { weight: '', reps: String(numReps), done: false }
                const prev = prevSets[si]
                const clave = `${ri}-${si}`
                return (
                  <Fragment key={clave}>
                  {/* El descanso entre series, como separador (no después de la última) */}
                  {si > 0 && !hideRest && (
                    <div className="flex items-center gap-2 px-6 h-3" aria-hidden>
                      <span className="flex-1 h-px bg-border/60" />
                      <span className="text-[11px] text-muted/80 tabular-nums">{restMin}:{String(restSecR).padStart(2, '0')}</span>
                      <span className="flex-1 h-px bg-border/60" />
                    </div>
                  )}
                  <SetRow
                    // Las bajadas sin hacer se vuelven a montar cuando la app les precarga el peso del back-off
                    key={ex.backoff && si > 0 && !s.done ? `bo-${s.weight}-${s.reps}` : 'serie'}
                    setNum={si + 1}
                    planLabel={ex.backoff ? etiquetaSerie(si, ex.backoff, repsPlan, ex.rir ? String(ex.rir) : undefined) : planSerie}
                    activa={filaActiva === clave}
                    onActivar={() => setFilaElegida(clave)}
                    initWeight={s.weight}
                    initReps={s.reps}
                    done={s.done}
                    rir={s.rir}
                    velocity={s.velocity}
                    firstVelocity={firstVelocityAtWeight(s.weight)}
                    prevWeight={prev?.weight}
                    prevReps={prev?.reps}
                    prevRir={prev?.rir}
                    weekRpe={plan.weeks?.[weekIdx]?.rpe}
                    rirObjetivo={ex.rir ? String(ex.rir) : undefined}
                    isMain={ex.isMain}
                    showVelocity={tracksVelocity(ex)}
                    showTarget={showPesosSugeridos}
                    onCommit={(w, r) => commitSet(ri, si, w, r)}
                    onToggle={(w, r) => { toggleSet(ri, si, w, r); setFilaElegida(null) /* los ajustes pasan a la que toca */ }}
                    onOpenCalc={(w) => setCalcWeight(parseFloat(w) || 0)}
                    onSetRir={(rir) => setRir(ri, si, rir)}
                    tipo={s.tipo} onSetTipo={(tipo) => setTipo(ri, si, tipo)}
                    onSetVelocity={(v) => setVelocity(ri, si, v)}
                  />
                  </Fragment>
                )
              })}

              <button onClick={() => addSet(ri)}
                className="mx-auto flex items-center justify-center gap-1 px-3 py-1.5 mt-0.5 rounded-lg text-muted hover:bg-bg-alt transition-colors text-xs font-semibold">
                <Plus className="w-3.5 h-3.5" /> Añadir serie
              </button>
              </>)}
            </div>
          )
        })}

        {(day.cooldownExercises?.length || 0) > 0 && <div className="px-4 pt-4"><VueltaCalma ejercicios={day.cooldownExercises} /></div>}

        {/* Botón finalizar flotante al fondo — siempre visible */}
        <div className="px-4 py-6">
          <button
            onClick={() => setShowFinish(true)}
            className={`w-full flex items-center justify-center gap-2 py-4 rounded-2xl font-bold text-base active:scale-[0.98] transition-all ${
              allComplete
                ? 'bg-ok text-white shadow-lg shadow-ok/20'
                : 'bg-ink text-white hover:opacity-90'
            }`}
            style={{ minHeight: '56px' }}>
            {allComplete
              ? <><CheckCircle2 className="w-5 h-5" /> ¡Sesión completada! Terminar</>
              : <><X className="w-4 h-4" /> Terminar entrenamiento</>
            }
          </button>
        </div>

        <div className="h-8" />
      </div>

      </div>
      )}

      {/* Modal confirmación terminar */}
      {showFinish && (
        <FinishWorkoutModal
          dayTitle={day.title}
          totalSetsDone={totalSetsDone}
          streak={streak}
          saving={saving}
          allComplete={allComplete}
          totalExs={totalExs}
          doneExs={doneExs}
          incompleteExercises={incompleteExercises}
          elapsedLabel={formatElapsed()}
          totalVolume={totalVolume}
          newRecords={newRecords}
          avgRir={avgRir}
          sessionRpe={sessionRpe}
          sessionRpeHalf={sessionRpeHalf}
          onSetSessionRpe={setSessionRpe}
          onToggleSessionRpeHalf={() => setSessionRpeHalf(h => !h)}
          reactionEmoji={reactionEmoji}
          onPickReaction={onPickReaction}
          showReactionComment={showReactionComment}
          reactionComment={reactionComment}
          onSetReactionComment={setReactionComment}
          molestiaZona={molestiaZona}
          onSetMolestiaZona={setMolestiaZona}
          onShare={shareAchievement}
          onConfirm={confirmFinish}
          onClose={() => setShowFinish(false)}
        />
      )}
    </div>
  )
}
