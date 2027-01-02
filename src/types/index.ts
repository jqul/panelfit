import { Especialidad } from '../lib/especialidades'
import { PlanName } from '../lib/plans'
import type { ObjetivoBloque } from '../lib/mesociclo'
import type { TipoSerie } from '../lib/tipoSerie'
import type { PapelEjercicio } from '../lib/papelEjercicio'
// ── USUARIOS ──────────────────────────────────────────
export interface UserProfile {
  uid: string; email: string; displayName: string; photoURL?: string
  role: 'super_admin' | 'trainer' | 'client'; approved?: boolean; trainerId?: string; createdAt: number
  clientLimit?: number
  planName?: PlanName
}

// ── CLIENTES ──────────────────────────────────────────
export interface ClientData {
  id: string; name: string; surname: string; weight: number; fatPercentage: number
  muscleMass: number; totalLifted: number; planDescription: string
  trainerId: string; token: string; createdAt: number; isActive?: boolean
  token_expires_at?: string | null  // el enlace de acceso deja de funcionar a partir de esta fecha (null = no caduca)
  phone?: string  // WhatsApp del cliente
  objetivo?: Especialidad | 'resistencia' | 'general'  // unificado con Especialidad
  altura?: number; genero?: string; fechanacimiento?: string
  label_ids?: string[]
  precio_mensual?: number  // solo para seguimiento del negocio del entrenador, no implica cobro real
  lesiones?: string        // limitaciones/lesiones relevantes para programar — solo lo ve el entrenador
  equipo_disponible?: string  // equipo con el que cuenta el cliente para entrenar — solo lo ve el entrenador
  /** Profesional del equipo que lleva a este cliente (null = sin asignar). */
  profesional_id?: string | null
  metricas_cliente?: string[]  // ids de Section (lib/progresoSections) que el cliente puede ver en su propio panel
  main_goal?: string  // objetivo principal del cliente en sus palabras — distinto de objetivo (especialidad/categoría)
  plan_last_opened_at?: string | null  // cuándo abrió el cliente su plan por última vez (null = nunca abrió el enlace)
  archivedAt?: number  // ms; archivado = no cuenta en el límite del plan y no puede abrir su panel
  archivadoMotivo?: string  // 'plan_terminado' si se archivó solo al terminar el plan (lib/autoArchivar)
}

// ── PLAN ──────────────────────────────────────────────
export interface Exercise {
  name: string; sets: string; weight: string; isMain: boolean
  comment: string; videoUrl?: string; videoUrls?: string[]
  requiresVideo?: boolean  // el entrenador pide vídeo de ejecución
  restSets?: number        // descanso entre series (seg)
  restAfter?: number       // descanso tras el ejercicio (seg)
  seriesType?: string      // id de SeriesTypeDef (normal, dropset, etc.)
  hideRest?: boolean       // oculta la cuenta atrás de descanso al cliente
  supersetId?: string      // ejercicios con el mismo id forman una superserie (sin descanso entre ellos)
  tempo?: string           // cadencia "excéntrica-pausa abajo-concéntrica-pausa arriba" en segundos, ej. "3-1-1-0" ('X' = explosivo)
  rir?: string             // RIR objetivo (repeticiones en reserva): "2-3", "1", "0-1". Lo ve el cliente al hacer la serie (lib/rirTarget.ts)
  enReadaptacion?: boolean // ejercicio terapéutico/de readaptación — pide dolor EVA 0-10 durante la sesión
  kind?: 'run' | 'libre'   // 'libre': sesión libre con texto y vídeo, sin series (lib/sesionLibre.ts). 'run': ejercicio de carrera/pista: se registra tiempo y distancia en vez de kg × reps (`sets` sigue siendo "NxM" para lo que lo lea)
  run?: RunSpec
  alternativas?: ExerciseAlternative[]  // plan B: sustituciones que el entrenador aprueba de antemano para este ejercicio (material ocupado, etc.)
  dolorSinSustituir?: boolean  // si le molesta algo con este ejercicio, no se le propone cambiarlo: se le dice que pare y se avisa al entrenador
  pesoPorLado?: boolean    // el peso se apunta por mano/lado (mancuernas, unilaterales): el volumen cuenta el doble (lib/volumen.ts)
  testRM?: boolean         // test de RM / AMRAP («tomar marca»): su mejor serie fija la marca para programar por % (lib/marcaRM.ts)
  backoff?: { pct: number; reps?: string }  // top set + back-off: la 1ª serie es la pesada y las demás bajan a ese % de lo que se movió en ella (lib/backoff.ts)
  papel?: PapelEjercicio   // competición, variante o accesorio: lo marca el entrenador; si no, se deduce del nombre (lib/papelEjercicio.ts). No es lo mismo que el músculo que trabaja
}

// Plan B de un ejercicio prescrito. Se identifica por nombre (como todo en el plan) y, si se conoce, por el id de la biblioteca.
export interface ExerciseAlternative { name: string; exerciseId?: string }

// Ejercicio de carrera. Por tiradas: `reps` tiradas de `distanceM` metros con
// `recoveryM` metros andando entre ellas (0 = sin recuperación medida; una
// tirada continua es reps 1). Con `durationSec` es un test de tiempo fijo
// (ej. Cooper, 12 min): el cliente registra la distancia alcanzada.
export interface RunSpec {
  reps: number
  distanceM: number
  recoveryM?: number
  intensity?: string
  durationSec?: number
}

export interface ExerciseVideoUpload {
  exerciseKey: string  // ex_w0_d0_r0
  videoUrl: string
  uploadedAt: number
}
export interface DayPlan { title: string; focus: string; exercises: Exercise[]; warmup?: string; warmupExercises?: Exercise[]; cooldownExercises?: Exercise[]; testIds?: string[] }
// objetivo / bloque: el mesociclo al que pertenece la semana (lib/mesociclo.ts): lo rellena aplicar un bloque o el entrenador a mano.
export interface WeekPlan { label: string; rpe: string; isCurrent: boolean; isDeload?: boolean; startDate?: string; endDate?: string; days: DayPlan[]; objetivo?: ObjetivoBloque; bloque?: string }

export interface TrainingPlan {
  clientId: string; type: string; restMain: number; restAcc: number; restWarn: number
  message?: string
  brandName?: string; brandLogo?: string
  pin?: string
  fechaInicio?: string
  autoWelcome?: boolean
  autoCheckin?: boolean
  autoInactividad?: boolean
  diasSemana?: number  // cuántos días entrena por semana
  diasElegidos?: number[]  // 0=lun,1=mar...6=dom (elegidos por cliente)
  verOtrasSemanas?: boolean  // el cliente puede hojear las demás semanas de su plan, en solo lectura (lo decide el entrenador; por defecto no)
  fechasSesion?: Record<string, string>  // sesiones que el entrenador ha movido: "w1_d2" → "2026-11-05" (lib/fechasPlan.ts)
  macros?: { kcal: number; protein: number; carbs: number; fats: number; notaMacros?: string }
  weeks: WeekPlan[]
  programId?: string; programName?: string  // programa de plantilla asignado, si lo hay
  customMessages?: Record<string, string>  // override por cliente de una plantilla de mensaje, keyed por id de plantilla
  marcas?: Record<string, { kg: number; fecha: string }>  // marcas de referencia puestas a mano, por nombre de ejercicio en minúsculas (lib/marcaRM.ts)
  competicion?: import('../lib/competicion').Competicion  // competición de powerlifting que se prepara: fecha, intentos y puntos (lib/competicion.ts)
  pesoMancuernas?: import('../lib/pesoMancuerna').PesoMancuernas  // con mancuernas se apunta el total (por defecto) o el de una (lib/pesoMancuerna.ts)
  /** Primera semana guiada (lib/calibracion): cuándo confirmó el entrenador las cargas de partida; hasta entonces el cliente está calibrando. */
  calibracion?: { confirmadaEl?: string }
  progresion?: import('../lib/progresionAuto').ProgresionPlan  // progresión automática: regla por defecto y por ejercicio (lib/progresionAuto.ts)
}

// ── PLANTILLAS ────────────────────────────────────────
export interface TrainingTemplate {
  id: string; trainerId: string; name: string; type: string; description: string
  weeks: WeekPlan[]; createdAt: number; updatedAt: number; label_ids?: string[]
  isPublic?: boolean
  /** Carpeta de la biblioteca de workouts ("Fuerza 2026", "Clientes online"…); sin carpeta, vacío. */
  carpeta?: string
}

// ── BIBLIOTECA ────────────────────────────────────────
// `especialidades` admite tanto los valores fijos de Especialidad como IDs de
// especialidades personalizadas que el entrenador puede crear, por eso es string[].
export interface LibraryVideo { url: string; label?: string; especialidades?: string[] }  // especialidades del vídeo — fuente de verdad
export interface LibraryExercise {
  id: string; trainerId: string; name: string; description?: string
  category?: string; especialidades?: string[]; videos: LibraryVideo[]; createdAt: number  // siempre array, nunca undefined
  tags?: string[]
  material?: string          // Barra, Mancuerna, Máquina... (vacío = se deduce del nombre)
  useCount?: number          // veces añadido a un plan (exercise_library.use_count)
  archivedAt?: number | null // archivado: no sale al crear planes nuevos, pero los planes y registros viejos siguen
  alternativas?: string[]    // nombres de ejercicios que lo sustituyen (por nombre: los planes también van por nombre)
}

// ── REGISTROS ─────────────────────────────────────────
export interface LogSet {
  weight: string; reps: string; rir?: number; velocity?: number
  timeSec?: number    // carrera: tiempo de la tirada (o duración fija del test)
  distanceM?: number  // carrera: metros de la tirada (o alcanzados en el test)
  isTest?: boolean    // carrera: test de tiempo fijo (Cooper) — distanceM es el resultado
  tipo?: TipoSerie    // la marca el cliente: calentamiento (no cuenta para volumen), dropset o al fallo (lib/tipoSerie)
  done?: boolean      // serie marcada como hecha. Se guarda true/false en cada serie al persistir el ejercicio; los registros antiguos no lo traen (lib/marcasSeries decide qué cuenta en ellos)
}
// sessionFinished: solo se usa en una entrada sintética con clave
// `finished_${dayKey}` (sets vacío, done:false) que ActiveWorkout escribe al
// terminar una sesión con ejercicios sin hacer — deliberadamente NO usa
// `done`/`dateDone` para no ensuciar los muchos sitios que cuentan
// ejercicios/fechas iterando todo TrainingLogs sin filtrar por clave.
// sustitucion: lo que el cliente hizo EN VEZ del ejercicio prescrito (la receta del plan no se toca). substituteName se mantiene
// con el mismo nombre que sustitucion.performedName porque estadísticas e historial leen ese campo.
// duda: el cliente pidió ayuda con la técnica de este ejercicio (fecha ISO); el entrenador lo ve en su cola.
// noContar: el entrenador lo ha sacado de las estadísticas (dato mal apuntado); no se borra (lib/cuentaEnProgreso).
// corregido: cuándo corrigió el entrenador los pesos/reps que apuntó el cliente (fecha ISO); se enseña al lado.
export interface ExerciseLog { sets: Record<number, LogSet>; done: boolean; note?: string; dateDone?: string; videoEjecucion?: string; substituteName?: string; sustitucion?: Sustitucion; duda?: string; sessionFinished?: boolean; dolorEva?: number; porLado?: boolean; noContar?: boolean; corregido?: string; sensacion?: 'facil' | 'correcto' | 'duro' }
export type SustitucionMotivo = 'material' | 'dolor' | 'preferencia' | 'tecnico'
// automatico = lo propuso la app (mismo grupo muscular); entrenador = estaba en su plan B; pendiente = lo eligió el cliente por su cuenta y falta que lo revise.
export type SustitucionAprobacion = 'automatico' | 'entrenador' | 'pendiente'
export interface Sustitucion {
  performedName: string
  performedExerciseId?: string
  reason: SustitucionMotivo
  approvedBy: SustitucionAprobacion
  zona?: string        // solo por dolor
  intensidad?: number  // solo por dolor, 0-10
  fecha: string        // AAAA-MM-DD
  enAdelante?: boolean // el cliente pide cambiarlo también en las próximas sesiones (lo decide el entrenador desde la Bandeja)
}
export type TrainingLogs = Record<string, ExerciseLog>

// ── PROGRESO ──────────────────────────────────────────
// (el historial de peso corporal usa WeightEntry de lib/clientWeight.ts,
// que sí coincide con la forma real { date, weight } usada en runtime)
export interface ProgressPhoto {
  id: string; clientId: string; date: string
  frontUrl?: string; backUrl?: string; sideUrl?: string
}

// ── CHECK-INS ─────────────────────────────────────────
export interface CheckinRespuesta { pregunta: string; respuesta: string }
export interface Checkin {
  id: string; clientId: string
  respuestas: CheckinRespuesta[]
  createdAt: number
}

// ── PERFIL ENTRENADOR ─────────────────────────────────
export interface TrainerProfile {
  displayName: string; brandName: string; brandLogo: string
  brandColor: string; phone: string; bio: string
  welcomeMsg: string; motivMsg: string
}
