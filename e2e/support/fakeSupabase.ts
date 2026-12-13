import type { BrowserContext, Route, Request } from '@playwright/test'
import { huellaAdmision } from './huellaServidor'
import { motivoRevision } from '../../src/lib/coachIa'
import { manejar as manejarArchivos, type Deps as DepsArchivos } from '../../supabase/functions/archivos-cliente/handler'
import { FORMATOS, TIPOS_ADMITIDOS, MAX_ARCHIVOS, MAX_BYTES, MAX_PENDIENTES_CLIENTE, BUCKET_ARCHIVOS, extensionDe, nombreVisible } from '../../src/lib/archivos'

// Un "Supabase de mentira" en memoria para las pruebas end-to-end. Se engancha a la red del navegador
// (nunca se habla con la base de datos real) y entiende lo justo de PostgREST, Auth y Storage para los
// flujos que se prueban. Lo que falta se registra en `unhandled` y los tests lo comprueban vacío, así que
// una consulta nueva de la app que el simulador no entienda hace fallar la prueba en vez de pasar en falso.
//
// Es una simulación: las funciones SQL reales (export_client_data, delete_client_data...) se prueban aparte
// con PGlite (supabase/hardening/tests). Aquí se prueba que la APP hace las llamadas correctas y reacciona bien.

export const FAKE_URL = 'https://e2e-supabase.test'
export const FAKE_ANON_KEY = 'e2e-anon-key'

type Row = Record<string, any>
type Tables = Record<string, Row[]>

// Tablas con datos de un cliente y la columna que lo identifica (como client_data_tables() en SQL).
const CLIENT_TABLES: [string, string][] = [
  ['checkins', 'clientId'], ['ciclo_tracking', 'client_id'], ['citas', 'client_id'], ['cohorte_clientes', 'client_id'],
  ['dietas', 'cliente_id'], ['encuestas', 'cliente_id'], ['exercise_usage_events', 'client_id'], ['foto_sessions', 'client_id'],
  ['fotos', 'cliente_id'], ['fv_profile_trials', 'client_id'], ['habitos', 'clientId'], ['notificaciones', 'client_id'],
  ['plan_history', 'clientId'], ['planes', 'clientId'], ['programacion_mensajes', 'clientId'], ['progress_photos', 'clientId'],
  ['push_subscriptions', 'client_id'], ['readiness_checkins', 'clientId'], ['registros', 'clientId'], ['registros_dolor', 'clientId'],
  ['registros_habitos', 'clientId'], ['registros_peso', 'clientId'], ['session_load', 'client_id'], ['session_reactions', 'clientId'],
  ['survey_responses', 'client_id'], ['survey_schedules', 'client_id'], ['test_resultados', 'client_id'], ['valoraciones', 'client_id'],
  ['solicitudes_programacion', 'client_id'], ['video_feedback', 'client_id'], ['waivers', 'clientId'], ['weekly_reviews', 'clientId'],
  ['archivos_cliente', 'client_id'], ['analisis_tecnica', 'client_id'],
]
const UNIQUE: Record<string, string[]> = { registros: ['clientId'], planes: ['clientId'], clientes: ['id', 'token'], entrenadores: ['uid'] }
const NO_AUTO_ID = new Set(['registros', 'planes', 'entrenadores', 'solicitudes_programacion'])
/** Igual que obtener/enviar_solicitud_programacion: ni revocado, ni caducado, ni agotado. */
const enlaceVigente = (e: Row) => e.activo && !(e.caduca_en && new Date(e.caduca_en).getTime() <= Date.now()) && e.usos < (e.un_solo_uso ? 1 : e.max_usos ?? Infinity)

const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url')
const jwt = (sub: string, email: string) => `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub, email, role: 'authenticated', aud: 'authenticated', exp: Math.floor(Date.now() / 1000) + 86400 })}.firma-e2e`
const subOf = (req: Request): string | null => {
  const m = (req.headers()['authorization'] || '').match(/^Bearer ([^.]+)\.([^.]+)\./)
  if (!m) return null
  try { return JSON.parse(Buffer.from(m[2], 'base64url').toString()).sub ?? null } catch { return null }
}

const CORS = {
  'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*',
  'access-control-expose-headers': '*',
}
const json = (route: Route, status: number, body: unknown, extra: Record<string, string> = {}) =>
  route.fulfill({ status, headers: { ...CORS, 'content-type': 'application/json', ...extra }, body: JSON.stringify(body) })
const empty = (route: Route, status = 204) => route.fulfill({ status, headers: CORS })
/** PNG de 1×1 píxel: lo que "devuelve" una URL firmada. */
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGD4DwABBAEAHdJ7KQAAAABJRU5ErkJggg==', 'base64')
/** Los bytes y el tipo del fichero de un formulario multipart (así sube supabase-js desde el navegador: el fichero va en la parte con `filename`, con el tipo del propio archivo). */
function archivoDeMultipart(cuerpo: Buffer | null, contentType: string): { bytes: Buffer; mime: string } {
  const vacio = { bytes: Buffer.alloc(0), mime: '' }
  if (!cuerpo) return vacio
  const limite = /boundary=(?:"([^"]+)"|([^;]+))/.exec(contentType)
  if (!limite) return { bytes: cuerpo, mime: contentType.split(';')[0].trim() } // no era multipart: el cuerpo es el fichero
  const marca = Buffer.from('--' + (limite[1] ?? limite[2]))
  let desde = 0
  while (true) {
    const ini = cuerpo.indexOf(marca, desde)
    if (ini < 0) return vacio
    const cabecera = cuerpo.indexOf('\r\n\r\n', ini)
    const fin = cuerpo.indexOf(marca, ini + marca.length)
    if (cabecera < 0 || fin < 0) return vacio
    const partes = cuerpo.subarray(ini, cabecera).toString('latin1')
    if (/filename=/.test(partes)) return { bytes: cuerpo.subarray(cabecera + 4, fin - 2), mime: /content-type:\s*([^\r\n;]*)/i.exec(partes)?.[1].trim() ?? '' }
    desde = fin
  }
}
/** Igual que `token_expires_at is null or token_expires_at > now()` de las funciones reales. */
const vigente = (c: Row) => !c.token_expires_at || new Date(String(c.token_expires_at)).getTime() > Date.now()

export interface AuthUser { id: string; email: string; password: string }

export class FakeSupabase {
  tables: Tables = {}
  users: AuthUser[] = []
  /** Peticiones que el simulador no sabe responder (el test comprueba que está vacío). */
  unhandled: string[] = []
  /** Funciones RPC que responden como si no existieran (p. ej., una migración que aún no está aplicada): para probar que la app no se rompe y deja reintentar. */
  rpcErrors = new Set<string>()
  /** Ficheros de Storage por bucket. */
  storage: Record<string, string[]> = {}
  removedFiles: { bucket: string; paths: string[] }[] = []
  /** Ficheros subidos con la API de Storage (el contenido no se guarda, solo dónde y cuánto pesaba). */
  uploads: { bucket: string; path: string; bytes: number }[] = []
  /** Los bytes de lo subido al depósito de archivos de los cuestionarios, por `bucket/ruta` (para que la función de comprobación y la descarga trabajen con el contenido real). */
  blobs: Record<string, Buffer> = {}
  /** Lecturas de ficheros: las firmadas (correctas) y las públicas (no deberían existir: los buckets son privados). */
  signedReads: string[] = []
  publicReads: string[] = []
  offline = false
  /** Todas las escrituras (POST/PATCH/DELETE a la API), por si un test quiere saber qué se envió. */
  writes: { method: string; table: string; body: unknown }[] = []

  seed(table: string, ...rows: Row[]) { (this.tables[table] ||= []).push(...rows) }
  rows(table: string): Row[] { return (this.tables[table] ||= []) }
  addUser(email: string, password: string, id: string = crypto.randomUUID()): AuthUser { const u = { id, email, password }; this.users.push(u); return u }

  async attach(context: BrowserContext) {
    await context.route(`${FAKE_URL}/**`, route => this.handle(route).catch(e => { this.unhandled.push(`ERROR ${route.request().method()} ${route.request().url()}: ${e}`); return json(route, 500, { message: String(e) }) }))
  }

  private session(u: AuthUser) {
    const access = jwt(u.id, u.email)
    return {
      access_token: access, token_type: 'bearer', expires_in: 86400, expires_at: Math.floor(Date.now() / 1000) + 86400,
      refresh_token: `refresh-${u.id}`,
      user: { id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email, email_confirmed_at: new Date().toISOString(), app_metadata: { provider: 'email' }, user_metadata: {}, created_at: new Date().toISOString() },
    }
  }

  private async handle(route: Route) {
    const req = route.request()
    const url = new URL(req.url())
    const method = req.method()
    if (method === 'OPTIONS') return empty(route)
    if (this.offline) return route.abort('internetdisconnected')
    const p = url.pathname

    if (p.startsWith('/auth/v1/')) return this.auth(route, req, p.slice('/auth/v1/'.length), url)
    if (p.startsWith('/rest/v1/rpc/')) return this.rpc(route, req, p.slice('/rest/v1/rpc/'.length))
    if (p.startsWith('/rest/v1/')) return this.rest(route, req, p.slice('/rest/v1/'.length), url)
    if (p.startsWith('/storage/v1/')) return this.storageApi(route, req, p.slice('/storage/v1/'.length))
    if (p === '/functions/v1/archivos-cliente') return this.funcionArchivos(route, req)
    if (p.startsWith('/functions/v1/')) return json(route, 200, {})
    this.unhandled.push(`${method} ${url.pathname}${url.search}`)
    return json(route, 404, { message: 'no simulado' })
  }

  // ── Auth ──
  private async auth(route: Route, req: Request, path: string, url: URL) {
    const body = req.postDataJSON?.() ?? {}
    if (path === 'signup') {
      if (this.users.some(u => u.email === body.email)) return json(route, 422, { code: 'user_already_exists', msg: 'User already registered' })
      const u = this.addUser(body.email, body.password)
      return json(route, 200, this.session(u))
    }
    if (path === 'token') {
      const grant = url.searchParams.get('grant_type')
      if (grant === 'password') {
        const u = this.users.find(x => x.email === body.email && x.password === body.password)
        return u ? json(route, 200, this.session(u)) : json(route, 400, { code: 'invalid_credentials', msg: 'Invalid login credentials' })
      }
      if (grant === 'refresh_token') {
        const u = this.users.find(x => `refresh-${x.id}` === body.refresh_token)
        return u ? json(route, 200, this.session(u)) : json(route, 400, { code: 'refresh_token_not_found', msg: 'Invalid Refresh Token' })
      }
    }
    if (path === 'user') {
      const sub = subOf(req); const u = this.users.find(x => x.id === sub)
      return u ? json(route, 200, this.session(u).user) : json(route, 401, { msg: 'invalid JWT' })
    }
    if (path === 'logout') return empty(route)
    this.unhandled.push(`${req.method()} /auth/v1/${path}`)
    return json(route, 404, { msg: 'auth no simulado' })
  }

  // ── PostgREST ──
  private matches(row: Row, filters: [string, string][]): boolean {
    return filters.every(([col, spec]) => {
      const dot = spec.indexOf('.'); const op = spec.slice(0, dot); const val = spec.slice(dot + 1)
      const cell = row[col]
      switch (op) {
        case 'not': return !this.matches(row, [[col, val]]) // not.is.null, not.eq.x…
        case 'eq': return String(cell) === val
        case 'neq': return String(cell) !== val
        case 'is': return val === 'null' ? cell === null || cell === undefined : String(cell) === val
        case 'in': return val.replace(/^\(|\)$/g, '').split(',').map(s => s.replace(/^"|"$/g, '')).includes(String(cell))
        case 'gt': return cell > val
        case 'gte': return cell >= val
        case 'lt': return cell < val
        case 'lte': return cell <= val
        case 'like': case 'ilike': return new RegExp('^' + val.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$', op === 'ilike' ? 'i' : '').test(String(cell ?? ''))
        default: this.unhandled.push(`filtro ${col}=${spec}`); return true
      }
    })
  }

  private async rest(route: Route, req: Request, table: string, url: URL) {
    const method = req.method()
    const prefer = req.headers()['prefer'] || ''
    const accept = req.headers()['accept'] || ''
    const reserved = new Set(['select', 'order', 'limit', 'offset', 'on_conflict', 'columns'])
    const filters = [...url.searchParams.entries()].filter(([k]) => !reserved.has(k))
    for (const [k] of filters) if (k === 'or' || k === 'and') this.unhandled.push(`filtro compuesto ${k} en ${table}`)
    const all = this.rows(table)
    const wantsRows = prefer.includes('return=representation')
    const respond = (rows: Row[], status = 200) => {
      if (accept.includes('vnd.pgrst.object')) {
        return rows.length === 1 ? json(route, status, rows[0]) : json(route, 406, { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned', details: `The result contains ${rows.length} rows` })
      }
      // Con «count=exact» (head/count de supabase-js) el total va tras la barra; si no, un asterisco, como PostgREST
      const total = prefer.includes('count=') ? String(rows.length) : '*'
      return json(route, status, rows, { 'content-range': rows.length ? `0-${rows.length - 1}/${total}` : `*/${total === '*' ? '*' : total}` })
    }

    if (method === 'GET' || method === 'HEAD') {
      let rows = all.filter(r => this.matches(r, filters))
      const order = url.searchParams.get('order')
      if (order) {
        const [col, dir] = order.split(',')[0].split('.')
        rows = [...rows].sort((a, b) => (a[col] > b[col] ? 1 : a[col] < b[col] ? -1 : 0) * (dir === 'desc' ? -1 : 1))
      }
      // `.range()` llega como offset + limit: sin el offset, paginar más de una página devolvía siempre la primera
      const limit = url.searchParams.get('limit')
      const offset = Number(url.searchParams.get('offset') || 0)
      if (limit || offset) rows = rows.slice(offset, limit ? offset + Number(limit) : undefined)
      return respond(structuredClone(rows))
    }

    const body = req.postDataJSON?.()
    this.writes.push({ method, table, body })

    if (method === 'POST') {
      const incoming: Row[] = Array.isArray(body) ? body : [body]
      const onConflict = url.searchParams.get('on_conflict')
      const merge = prefer.includes('resolution=merge-duplicates')
      const ignore = prefer.includes('resolution=ignore-duplicates')
      const out: Row[] = []
      for (const r of incoming) {
        const keys = onConflict ? onConflict.split(',') : UNIQUE[table] ?? []
        const clash = keys.length ? all.find(x => keys.every(k => x[k] === r[k])) : undefined
        const anyUnique = (UNIQUE[table] ?? []).some(k => all.some(x => x[k] !== undefined && x[k] === r[k]))
        if (clash && merge) { Object.assign(clash, r); out.push(clash); continue }
        if (clash && ignore) continue
        if (!onConflict && anyUnique) return json(route, 409, { code: '23505', message: `duplicate key value violates unique constraint on ${table}` })
        const row = { ...r }
        if (row.id === undefined && !NO_AUTO_ID.has(table)) row.id = crypto.randomUUID()
        // El trigger de checkins (migración 20261122000020): la huella de una ficha y el contenido de una revisión los escribe el servidor, no quien manda la fila
        if (table === 'checkins') {
          const raro = this.triggerCheckins(row)
          if (raro) return json(route, 400, { code: '23514', message: raro })
        }
        // El trigger de survey_responses (migración 20261125000010): valida y reescribe los archivos citados
        if (table === 'survey_responses') {
          const raro = this.triggerRespuesta(row)
          if (raro) return json(route, 400, { code: '22023', message: raro })
        }
        all.push(row); out.push(row)
        if (table === 'survey_responses') this.vincularRespuesta(row)
      }
      return wantsRows ? respond(structuredClone(out), 201) : empty(route, 201)
    }

    if (method === 'PATCH') {
      const rows = all.filter(r => this.matches(r, filters))
      rows.forEach(r => { Object.assign(r, body); if (table === 'checkins') this.triggerCheckins(r) })
      return wantsRows ? respond(structuredClone(rows)) : empty(route)
    }

    if (method === 'DELETE') {
      const gone = all.filter(r => this.matches(r, filters))
      this.tables[table] = all.filter(r => !gone.includes(r))
      // Como la cascada de la base de datos: al borrar un lead se va su solicitud
      if (table === 'leads') this.tables.solicitudes_programacion = this.rows('solicitudes_programacion').filter(s => !gone.some(g => g.id === s.lead_id))
      return wantsRows ? respond(structuredClone(gone)) : empty(route)
    }

    this.unhandled.push(`${method} /rest/v1/${table}`)
    return json(route, 405, { message: 'método no simulado' })
  }

  /** El trigger BEFORE INSERT/UPDATE de checkins: pone la huella SHA-256 de las fichas y reescribe las revisiones con la huella de la ficha que indican. Devuelve el error si la fila no vale. */
  private triggerCheckins(row: Row): string | null {
    if (row.tipo === 'intake') { row.huella = huellaAdmision(row.respuestas); return null }
    if (row.tipo === 'parq_revisado') {
      const id = (Array.isArray(row.respuestas) ? row.respuestas : []).find((e: Row) => e && e.pregunta === 'admision')?.respuesta
      const ficha = this.rows('checkins').find(c => c.id === id && c.tipo === 'intake' && c.clientId === row.clientId)
      if (!ficha) return 'La revisión debe indicar una ficha de admisión de este cliente'
      row.huella = huellaAdmision(ficha.respuestas)
      row.respuestas = [{ pregunta: 'admision', respuesta: String(ficha.id) }]
      return null
    }
    row.huella = null
    return null
  }

  // ── RPC ──
  private async rpc(route: Route, req: Request, fn: string) {
    const args = req.postDataJSON?.() ?? {}
    const me = subOf(req)
    if (this.rpcErrors.has(fn)) return json(route, 404, { code: 'PGRST202', message: `Could not find the function public.${fn}` })
    switch (fn) {
      case 'get_client_by_token': {
        // Igual que la función real: sin las columnas privadas del entrenador.
        const rows = this.rows('clientes').filter(c => c.token === args.p_token && vigente(c)).slice(0, 1)
          .map(c => ({ ...c, notas_privadas: null, alerts: [], label_ids: [], precio_mensual: null, lesiones: null, equipo_disponible: null }))
        return json(route, 200, rows)
      }
      case 'get_client_link_status': {
        const c = this.rows('clientes').find(x => x.token === args.p_token)
        return json(route, 200, c ? (vigente(c) ? 'ok' : 'expired') : null)
      }
      case 'claim_client_by_token': {
        const c = this.rows('clientes').find(x => x.token === args.p_token && !x.auth_user_id && vigente(x))
        if (c && me) c.auth_user_id = me
        return empty(route)
      }
      case 'mark_plan_opened': {
        const c = this.rows('clientes').find(x => x.token === args.p_token && vigente(x))
        if (c) c.plan_last_opened_at = new Date().toISOString()
        return empty(route)
      }
      // Lo que le toca responder al cliente con sesión: los envíos activos para él (o para todos) que aún no ha contestado. Una simplificación de la lógica real (bloque18).
      case 'encuestas_pendientes': {
        const c = this.rows('clientes').find(x => x.auth_user_id === me)
        if (!c) return json(route, 200, [])
        const pendientes = this.rows('survey_schedules')
          .filter(s => s.active !== false && (s.client_id === c.id || s.client_id === null) && !this.rows('survey_responses').some(r => r.client_id === c.id && r.template_id === s.template_id))
          .flatMap(s => { const t = this.rows('survey_templates').find(x => x.id === s.template_id); return t ? [{ template_id: t.id, schedule_id: s.id, nombre: t.name, preguntas: t.questions, trainer_id: t.trainer_id }] : [] })
        return json(route, 200, pendientes)
      }
      // Strava (la seguridad real la prueba bloque41): ¿hay conexión para el cliente que llama?
      case 'strava_estado': {
        const c = this.rows('clientes').find(x => x.auth_user_id === me)
        const con = c ? this.rows('strava_conexiones').find(x => x.client_id === c.id) : undefined
        return json(route, 200, [{ conectado: !!con, ultima_sync: con?.ultima_sync ?? null }])
      }
      // Aviso de fin de descanso (la seguridad real la prueba bloque39): una fila por cliente con su token
      case 'marcar_descanso': {
        const c = this.rows('clientes').find(x => x.auth_user_id === me)
        if (!c) return json(route, 403, { message: 'No eres un cliente', code: '42501' })
        const resto = this.rows('descansos').filter(d => d.client_id !== c.id)
        this.tables.descansos = args.p_token ? [...resto, { client_id: c.id, token: args.p_token, segundos: args.p_segundos }] : resto
        return json(route, 200, c.id)
      }
      case 'recordatorio_diario_cliente': {
        const c = this.rows('clientes').find(x => x.auth_user_id === me)
        if (c) c.recordatorio_diario = !!args.p_activo
        return json(route, 200, !!c)
      }
      // Horario de citas (simplificado: la base de datos real comprueba franjas, antelación y margen)
      case 'agenda_cliente': {
        const c = this.rows('clientes').find(x => x.auth_user_id === me)
        const h = c && this.rows('horario_citas').find(x => x.trainer_id === c.trainerId)
        if (!c) return json(route, 200, null)
        if (!h || !(h.franjas || []).length) return json(route, 200, { horario: null, ocupado: [] })
        const ocupado = this.rows('citas').filter(x => x.trainer_id === c.trainerId && x.status !== 'cancelada').map(x => ({ inicio: x.start_at, fin: x.end_at }))
        return json(route, 200, { horario: { franjas: h.franjas, duracion_min: h.duracion_min, margen_min: h.margen_min, antelacion_horas: h.antelacion_horas, autoconfirmar: h.autoconfirmar, dias_vista: h.dias_vista ?? 60, cancelar_horas: h.cancelar_horas ?? 0 }, ocupado })
      }
      case 'reservar_cita': {
        const c = this.rows('clientes').find(x => x.auth_user_id === me)
        const h = c && this.rows('horario_citas').find(x => x.trainer_id === c.trainerId)
        if (!c || !h) return json(route, 200, { error: 'sin_horario' })
        const inicio = new Date(args.p_inicio)
        const fin = new Date(inicio.getTime() + h.duracion_min * 60000)
        if (this.rows('citas').some(x => x.trainer_id === c.trainerId && x.status !== 'cancelada' && new Date(x.start_at) < fin && new Date(x.end_at) > inicio)) return json(route, 200, { error: 'ocupado' })
        const cita = { id: crypto.randomUUID(), trainer_id: c.trainerId, client_id: c.id, title: 'Cita reservada', start_at: inicio.toISOString(), end_at: fin.toISOString(), status: h.autoconfirmar ? 'confirmada' : 'pendiente', notes: '' }
        this.rows('citas').push(cita)
        return json(route, 200, { id: cita.id, status: cita.status })
      }
      // Clases de grupo (simplificado: la base de datos real comprueba días vista, plazo de cancelación y bloquea la
      // clase al apuntar; lo prueba bloque33)
      case 'clases_cliente': {
        const c = this.rows('clientes').find(x => x.auth_user_id === me)
        if (!c) return json(route, 200, [])
        const plazas = this.rows('clase_plazas')
        const out = this.rows('clases').filter(k => k.trainer_id === c.trainerId && !k.cancelada && new Date(k.start_at) > new Date())
          .sort((a, b) => String(a.start_at).localeCompare(String(b.start_at)))
          .map(k => {
            const de = plazas.filter(p => p.clase_id === k.id).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))
            const mia = de.find(p => p.client_id === c.id)
            const espera = de.filter(p => p.estado === 'espera')
            return { id: k.id, titulo: k.titulo, start_at: k.start_at, end_at: k.end_at, notas: k.notas ?? '', aforo: k.aforo,
              ocupadas: de.filter(p => p.estado === 'reservada').length, en_espera: espera.length, mi_estado: mia?.estado ?? null,
              mi_puesto: mia?.estado === 'espera' ? espera.indexOf(mia) + 1 : null, cancelar_horas: 0,
              online: !!k.enlace, enlace: mia?.estado === 'reservada' ? (k.enlace ?? null) : null }
          })
        return json(route, 200, out)
      }
      case 'reservar_clase': {
        const c = this.rows('clientes').find(x => x.auth_user_id === me)
        const k = this.rows('clases').find(x => x.id === args.p_clase)
        if (!c || !k || k.trainer_id !== c.trainerId) return json(route, 403, { code: '42501', message: 'no_autorizado' })
        const plazas = this.rows('clase_plazas')
        let mia = plazas.find(p => p.clase_id === k.id && p.client_id === c.id)
        if (!mia) {
          const llena = plazas.filter(p => p.clase_id === k.id && p.estado === 'reservada').length >= k.aforo
          mia = { clase_id: k.id, client_id: c.id, estado: llena ? 'espera' : 'reservada', created_at: new Date().toISOString() }
          plazas.push(mia)
        }
        return json(route, 200, mia.estado)
      }
      case 'cancelar_clase': {
        const c = this.rows('clientes').find(x => x.auth_user_id === me)
        const plazas = this.rows('clase_plazas')
        const i = plazas.findIndex(p => p.clase_id === args.p_clase && p.client_id === c?.id)
        if (i < 0) return json(route, 200, false)
        const [quitada] = plazas.splice(i, 1)
        const primera = plazas.filter(p => p.clase_id === args.p_clase && p.estado === 'espera').sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))[0]
        if (quitada.estado === 'reservada' && primera) primera.estado = 'reservada'
        return json(route, 200, true)
      }
      // Respuesta del entrenador a una sesión: el cliente la marca como leída (la seguridad real la prueba bloque45)
      case 'marcar_respuesta_leida': {
        const c = this.rows('clientes').find(x => x.auth_user_id === me)
        const r = this.rows('respuestas_sesion').find(x => x.id === args.p_id && x.client_id === c?.id)
        if (r && !r.leida_at) r.leida_at = new Date().toISOString()
        return empty(route)
      }
      case 'profesionales_del_equipo': {
        const owner = args.p_owner
        const miembros = this.rows('team_members').filter(t => t.owner_id === owner).map(t => t.member_uid)
        if (me !== owner && !miembros.includes(me)) return json(route, 200, [])
        const nombre = (uid: string) => { const e = this.rows('entrenadores').find(x => x.uid === uid); return e?.displayName || e?.email || uid }
        return json(route, 200, [owner, ...miembros].map(uid => ({ uid, nombre: nombre(uid) })))
      }
      case 'get_trainer_referral_slug': return json(route, 200, null)
      // Página pública del entrenador y su formulario de contacto. La lógica de verdad (validación, duplicados, tope por hora)
      // la prueba supabase/hardening/tests/bloque20; aquí solo lo justo para probar la página.
      case 'get_public_trainer_page': {
        const e = this.rows('entrenadores').find(x => x.slug === args.p_slug && x.public_page?.activa)
        return json(route, 200, e ? [{ displayName: e.displayName, public_page: e.public_page }] : [])
      }
      case 'submit_lead': {
        const e = this.rows('entrenadores').find(x => x.slug === args.p_slug && x.public_page?.activa)
        if (!e) return json(route, 400, { code: 'P0001', message: 'Página no encontrada o inactiva' })
        if (!args.p_email && !args.p_phone) return json(route, 400, { code: 'P0001', message: 'Déjame un correo o un teléfono para poder contestarte' })
        const ultimaHora = this.rows('leads').filter(l => l.trainer_id === e.uid && l.created_at > Date.now() - 3600_000).length
        if (ultimaHora >= 10) return json(route, 400, { code: 'P0001', message: 'Demasiados mensajes en poco tiempo. Inténtalo de nuevo más tarde.' })
        this.rows('leads').push({ id: crypto.randomUUID(), trainer_id: e.uid, name: args.p_name, email: args.p_email ?? null, phone: args.p_phone ?? null, message: args.p_message ?? null, status: 'nuevo', created_at: Date.now(), referred_by_client_id: null })
        return empty(route)
      }
      // Solicitud de programación inicial por enlace público. La lógica de verdad (revocado/caducado/agotado, límites, alarma del PAR-Q,
      // sin consentimiento no se guardan las respuestas de salud) la prueba supabase/hardening/tests/bloque40; aquí lo justo para probar la app.
      case 'crear_enlace_programacion': {
        if (!this.rows('entrenadores').some(x => x.uid === me)) return json(route, 403, { code: '42501', message: 'No autorizado' })
        const dias = args.p_dias_caducidad as number | null
        const fila = {
          id: crypto.randomUUID(), trainer_id: me, nombre: args.p_nombre, slug: (crypto.randomUUID() + crypto.randomUUID()).replace(/-/g, '').slice(0, 32),
          caduca_en: dias ? new Date(Date.now() + dias * 86400_000).toISOString() : null, max_usos: args.p_max_usos ?? null, un_solo_uso: !!args.p_un_solo_uso,
          mostrar_foto: !!args.p_mostrar_foto, activo: true, usos: 0, ultimo_uso_en: null, creado_en: new Date().toISOString(), revocado_en: null, revocado_por: null,
        }
        this.rows('programacion_enlaces').push(fila)
        return json(route, 200, fila)
      }
      case 'revocar_enlace_programacion': {
        const e = this.rows('programacion_enlaces').find(x => x.id === args.p_id && x.trainer_id === me)
        if (!e) return json(route, 400, { code: 'P0001', message: 'Enlace no encontrado' })
        if (e.activo) Object.assign(e, { activo: false, revocado_en: new Date().toISOString(), revocado_por: me })
        return empty(route)
      }
      case 'obtener_enlace_programacion': {
        const e = this.rows('programacion_enlaces').find(x => x.slug === args.p_slug)
        if (!e || !enlaceVigente(e)) return json(route, 200, null)
        const t = this.rows('entrenadores').find(x => x.uid === e.trainer_id)
        return json(route, 200, { entrenador: t?.profile?.displayName || t?.displayName, marca: t?.profile?.brandName || null, logo: e.mostrar_foto ? t?.profile?.brandLogo ?? null : null })
      }
      case 'enviar_solicitud_programacion': {
        const previa = this.rows('solicitudes_programacion').find(s => s.clave_envio === args.p_clave)
        if (previa) return json(route, 200, previa.parq_alarma ? 'revisar' : 'ok')
        const e = this.rows('programacion_enlaces').find(x => x.slug === args.p_slug)
        if (!e || !enlaceVigente(e)) return json(route, 400, { code: 'P0001', message: 'Este enlace ya no está disponible' })
        if (!args.p_email && !args.p_telefono) return json(route, 400, { code: 'P0001', message: 'Déjame un correo o un teléfono para poder contestarte' })
        // V1: solo mayores de 18, con o sin consentimiento de salud (igual que limpiar_respuestas_programacion)
        const edad = Number((args.p_respuestas as Record<string, unknown> | undefined)?.edad)
        if (!(edad >= 18 && edad <= 100)) return json(route, 400, { code: 'P0001', message: 'Esta solicitud es solo para mayores de 18 años' })
        const salud = !!args.p_consiente_salud
        const resp = { ...(args.p_respuestas ?? {}) }
        if (!salud) for (const k of ['rechaza', 'molestias', 'molestias_detalle', 'peso', 'altura', 'edad', 'fase', 'sueno', 'estres']) delete resp[k]
        const parq = salud ? (args.p_parq as boolean[]) : null
        const alarma = !!parq && [0, 1, 2, 3].some(i => parq[i] === true)
        const asistente = salud && !!args.p_consiente_asistente
        const lead = {
          id: crypto.randomUUID(), trainer_id: e.trainer_id, name: args.p_nombre, email: args.p_email ?? null, phone: args.p_telefono ?? null,
          message: alarma ? 'Solicitud de programación inicial: necesita revisión personal antes de programar' : 'Solicitud de programación inicial',
          status: alarma ? 'revisar' : 'nuevo', created_at: Date.now(), referred_by_client_id: null, origen: 'programacion', enlace_id: e.id,
        }
        this.rows('leads').push(lead)
        this.rows('solicitudes_programacion').push({
          lead_id: lead.id, trainer_id: e.trainer_id, client_id: null, clave_envio: args.p_clave, consentimiento_salud: salud, consentimiento_asistente: asistente,
          consentimiento_version: args.p_version, consentimiento_en: new Date().toISOString(), respuestas: resp, parq, parq_alarma: alarma, seguimiento_autorizado: false,
          preparar_borrador: asistente && !alarma, borrador_estado: 'sin_generar', propuesta: null, razones: null, criterios_version: null, created_at: new Date().toISOString(),
        })
        Object.assign(e, { usos: e.usos + 1, ultimo_uso_en: new Date().toISOString() })
        return json(route, 200, alarma ? 'revisar' : 'ok')
      }
      case 'autorizar_seguimiento_solicitud': {
        const lead = this.rows('leads').find(l => l.id === args.p_lead_id && l.trainer_id === me && l.origen === 'programacion')
        if (!lead) return json(route, 403, { code: '42501', message: 'No autorizado' })
        Object.assign(this.rows('solicitudes_programacion').find(s => s.lead_id === lead.id) ?? {}, { seguimiento_autorizado: !!args.p_autorizado })
        return empty(route)
      }
      case 'coach_ia_resumen': {
        // Igual que la función de la base de datos: solo si el entrenador está en la lista de habilitados; sin respuestas ni PAR-Q, con el motivo ya calculado
        if (!this.rows('coach_ia_habilitados').some(h => h.trainer_id === me)) return json(route, 200, { activo: false, casos: [] })
        const casos = this.rows('solicitudes_programacion').filter(sol => sol.trainer_id === me && !sol.client_id).filter(sol => !['convertido', 'descartado'].includes(this.rows('leads').find(l => l.id === sol.lead_id)?.status)).map(sol => {
          const lead = this.rows('leads').find(l => l.id === sol.lead_id)
          return { lead_id: sol.lead_id, nombre: lead?.name ?? '', estado_lead: lead?.status ?? 'nuevo', recibido_en: sol.created_at, estado: sol.borrador_estado, motivo: motivoRevision(sol as never), borrador_generado_en: sol.borrador_generado_en ?? null }
        })
        return json(route, 200, { activo: true, casos })
      }
      // Igual que la función de la base de datos: solo la ficha del cliente con sesión, solo rellena lo vacío y el peso es su primer pesaje
      case 'cliente_guardar_datos_basicos': {
        const c = this.rows('clientes').find(x => x.auth_user_id === me && !x.archived_at)
        if (!c) return json(route, 403, { code: '42501', message: 'No autorizado' })
        const hoy = new Date(); const dia = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`
        if (!c.genero) c.genero = args.p_genero ?? null
        if (!c.fechanacimiento) c.fechanacimiento = args.p_nacimiento
        if (!c.altura) c.altura = args.p_altura
        if (!c.weight) c.weight = args.p_peso
        if (!this.rows('registros_peso').some(r => r.clientId === c.id && r.date === dia)) this.rows('registros_peso').push({ id: crypto.randomUUID(), clientId: c.id, weight: args.p_peso, date: dia })
        return json(route, 200, { genero: c.genero, fechanacimiento: c.fechanacimiento, altura: c.altura, peso: c.weight })
      }
      case 'decidir_borrador_solicitud': {
        // Igual que la función de la base de datos: solo el dueño; aprobar exige un borrador listo; descartar no conserva la propuesta
        const lead = this.rows('leads').find(l => l.id === args.p_lead_id && l.trainer_id === me && l.origen === 'programacion')
        if (!lead) return json(route, 403, { code: '42501', message: 'No autorizado' })
        const sol = this.rows('solicitudes_programacion').find(s => s.lead_id === lead.id)
        if (!sol || sol.client_id) return json(route, 400, { code: 'P0001', message: 'La solicitud ya no admite cambios' })
        if (args.p_decision === 'aprobar') {
          if (sol.borrador_estado !== 'listo_para_revisar') return json(route, 400, { code: 'P0001', message: 'No hay un borrador listo para aprobar' })
          Object.assign(sol, { borrador_estado: 'aprobado', borrador_decidido_en: new Date().toISOString() })
        } else if (args.p_decision === 'descartar') {
          if (!['listo_para_revisar', 'aprobado'].includes(sol.borrador_estado)) return json(route, 400, { code: 'P0001', message: 'No hay borrador que descartar' })
          Object.assign(sol, { borrador_estado: 'descartado', borrador_decidido_en: new Date().toISOString(), propuesta: null, razones: null })
          if (lead.status === 'borrador_listo') lead.status = 'nuevo'
        } else return json(route, 400, { code: 'P0001', message: 'Decisión no válida' })
        return json(route, 200, 'ok')
      }
      case 'vincular_solicitud_cliente': {
        const lead = this.rows('leads').find(l => l.id === args.p_lead_id && l.trainer_id === me && l.origen === 'programacion')
        const cli = this.rows('clientes').find(c => c.id === args.p_client_id && c.trainerId === me)
        if (!lead || !cli) return json(route, 403, { code: '42501', message: 'No autorizado' })
        Object.assign(this.rows('solicitudes_programacion').find(s => s.lead_id === lead.id) ?? {}, { client_id: cli.id })
        lead.status = 'convertido'
        return empty(route)
      }
      // archivo_reservar (migración 20261125000010): las mismas reglas que la función SQL, que se prueba aparte con PGlite
      case 'archivo_reservar': {
        const cliente = this.rows('clientes').find(c => c.auth_user_id === me)
        if (!cliente) return json(route, 403, { code: '42501', message: 'No autorizado' })
        const no = (codigo: string) => json(route, 200, { ok: false, codigo })
        if (cliente.archived_at) return no('archivado')
        const plantilla = this.rows('survey_templates').find(t => t.id === args.p_template_id && t.trainer_id === cliente.trainerId)
        const preguntas: Row[] = Array.isArray(plantilla?.questions) ? plantilla!.questions : []
        if (!preguntas.some(q => q.id === args.p_question_id && q.type === 'archivos')) return no('pregunta')
        const nombre = nombreVisible(String(args.p_nombre ?? ''))
        const ext = extensionDe(nombre)
        const formato = FORMATOS.find(x => x.ext === ext)
        if (!formato) return no('formato')
        const tamano = Number(args.p_tamano)
        if (!(tamano >= 1 && tamano <= MAX_BYTES)) return no('tamano')
        const propias = this.rows('archivos_cliente').filter(x => x.client_id === cliente.id && ['reservado', 'verificado'].includes(x.estado))
        if (propias.filter(x => x.template_id === args.p_template_id && x.question_id === args.p_question_id).length >= MAX_ARCHIVOS) return no('limite_pregunta')
        if (propias.length >= MAX_PENDIENTES_CLIENTE) return no('limite_cliente')
        const id = crypto.randomUUID(); const ruta = `${cliente.id}/${id}.${ext}`
        this.rows('archivos_cliente').push({ id, client_id: cliente.id, template_id: args.p_template_id, question_id: args.p_question_id, ruta, nombre, ext, tipo: formato.mime, tamano, estado: 'reservado', response_id: null, created_at: new Date().toISOString() })
        return json(route, 200, { ok: true, id, ruta, tipo: formato.mime, nombre })
      }
      case 'find_trainer_by_email': return json(route, 200, null)
      case 'delete_client_data': {
        const id = args.p_client_id as string
        const client = this.rows('clientes').find(c => c.id === id)
        if (!client || client.trainerId !== me) return json(route, 403, { code: '42501', message: 'No autorizado' })
        const counts: Record<string, number> = {}
        for (const [t, col] of CLIENT_TABLES) {
          const before = this.rows(t).length
          this.tables[t] = this.rows(t).filter(r => String(r[col]) !== id)
          if (before !== this.tables[t].length) counts[t] = before - this.tables[t].length
        }
        this.tables.consentimientos = this.rows('consentimientos').filter(r => r.clientId !== id)
        this.tables.clientes = this.rows('clientes').filter(c => c.id !== id)
        this.rows('registro_borrados').push({ id: crypto.randomUUID(), client_id: id, trainer_id: me, filas: counts })
        return json(route, 200, { ...counts, clientes: 1 })
      }
      default:
        this.unhandled.push(`rpc ${fn}`)
        return json(route, 404, { message: `rpc ${fn} no simulada` })
    }
  }

  // ── Archivos de los cuestionarios ──
  /** La función de borde archivos-cliente: el MANEJADOR REAL (supabase/functions/archivos-cliente/handler.ts, con su validador de bytes) sobre las tablas y el depósito simulados. */
  private async funcionArchivos(route: Route, req: Request) {
    const jwt = (req.headers()['authorization'] || '').replace(/^Bearer\s+/i, '')
    const sub = (j: string): string | null => { try { return JSON.parse(Buffer.from(j.split('.')[1] ?? '', 'base64url').toString()).sub ?? null } catch { return null } }
    const filas = () => this.rows('archivos_cliente')
    const clave = (ruta: string) => `${BUCKET_ARCHIVOS}/${ruta}`
    const deps: DepsArchivos = {
      usuario: async j => { const id = sub(j); return id && this.users.some(u => u.id === id) ? id : null },
      clienteDe: async uid => this.rows('clientes').find(c => c.auth_user_id === uid)?.id ?? null,
      puedeGestionar: async (j, clientId) => this.rows('clientes').some(c => c.id === clientId && c.trainerId === sub(j)),
      fila: async id => (filas().find(x => x.id === id) as any) ?? null,
      filasDeCliente: async cid => filas().filter(x => x.client_id === cid).map(x => ({ ruta: x.ruta })),
      marcarVerificado: async (id, tamano, tipo) => { const x = filas().find(y => y.id === id); if (!x || x.estado !== 'reservado') return false; Object.assign(x, { estado: 'verificado', tamano, tipo, verificado_at: new Date().toISOString() }); return true },
      marcarRechazado: async (id, motivo) => { const x = filas().find(y => y.id === id); if (!x || x.estado !== 'reservado') return false; Object.assign(x, { estado: 'rechazado', motivo }); return true },
      marcarBorrando: async id => { const x = filas().find(y => y.id === id); if (!x || !['reservado', 'verificado', 'rechazado'].includes(x.estado) || x.response_id) return false; x.estado = 'borrando'; return true },
      borrarFila: async (id, estado) => { this.tables.archivos_cliente = filas().filter(x => !(x.id === id && x.estado === estado)) },
      descargar: async ruta => { const b = this.blobs[clave(ruta)]; return b ? new Uint8Array(b) : null },
      borrar: async rutas => {
        for (const r of rutas) delete this.blobs[clave(r)]
        this.storage[BUCKET_ARCHIVOS] = (this.storage[BUCKET_ARCHIVOS] ?? []).filter(x => !rutas.includes(x))
        this.removedFiles.push({ bucket: BUCKET_ARCHIVOS, paths: rutas })
        return true
      },
      listarCarpeta: async cid => Object.keys(this.blobs).filter(k => k.startsWith(clave(cid + '/'))).map(k => k.slice(BUCKET_ARCHIVOS.length + 1)),
    }
    const r = await manejarArchivos({ metodo: req.method(), jwt, cuerpo: req.postDataJSON?.() ?? null }, deps)
    return json(route, r.status, r.cuerpo)
  }

  /** El trigger BEFORE de survey_responses: cada archivo citado en una pregunta de archivos tiene que ser del cliente, de esa pregunta y plantilla, estar verificado y no repetirse; se reescribe con los datos de la tabla. */
  private triggerRespuesta(row: Row): string | null {
    const plantilla = this.rows('survey_templates').find(t => t.id === row.template_id)
    const preguntas: Row[] = (Array.isArray(plantilla?.questions) ? plantilla!.questions : []).filter((q: Row) => q.type === 'archivos')
    for (const q of preguntas) {
      const val = row.answers?.[q.id]
      if (val === undefined || val === null || (Array.isArray(val) && !val.length)) continue
      if (!Array.isArray(val) || val.length > MAX_ARCHIVOS) return 'Archivos no válidos'
      const nuevos: Row[] = []
      for (const e of val) {
        const x = e && typeof e === 'object' ? this.rows('archivos_cliente').find(y => y.id === e.id) : undefined
        const vale = !!x && x.client_id === row.client_id && x.template_id === row.template_id && x.question_id === q.id
          && (x.estado === 'verificado' || (['enviado', 'caducado'].includes(x.estado) && x.response_id === row.id)) && !nuevos.some(n => n.id === x.id)
        if (!vale) return 'Archivo no válido'
        nuevos.push({ id: x!.id, nombre: x!.nombre, tamano: x!.tamano, tipo: x!.tipo })
      }
      row.answers[q.id] = nuevos
    }
    return null
  }

  /** El trigger AFTER de survey_responses: los archivos citados pasan a «enviado» con su respuesta. */
  private vincularRespuesta(row: Row) {
    const plantilla = this.rows('survey_templates').find(t => t.id === row.template_id)
    const ids = new Set<string>()
    for (const q of (Array.isArray(plantilla?.questions) ? plantilla!.questions : []).filter((x: Row) => x.type === 'archivos')) for (const e of Array.isArray(row.answers?.[q.id]) ? row.answers[q.id] : []) ids.add(e.id)
    for (const x of this.rows('archivos_cliente')) if (ids.has(x.id) && x.estado === 'verificado') Object.assign(x, { estado: 'enviado', response_id: row.id, enviado_at: new Date().toISOString() })
  }

  // ── Storage ──
  private async storageApi(route: Route, req: Request, path: string) {
    const method = req.method()
    // Las subidas llegan como formulario con el fichero (no es JSON): solo las demás operaciones llevan cuerpo JSON.
    let body: any = {}
    try { body = req.postDataJSON?.() ?? {} } catch { /* subida multipart */ }
    let m: RegExpMatchArray | null
    if (method === 'POST' && (m = path.match(/^object\/list\/([^/]+)$/))) {
      const prefix = String(body.prefix ?? '').replace(/\/$/, '')
      const files = (this.storage[m[1]] ??= []).filter(f => f.startsWith(prefix + '/'))
      const names = new Map<string, { name: string; id: string | null }>()
      for (const f of files) {
        const rest = f.slice(prefix.length + 1); const [first, ...more] = rest.split('/')
        names.set(first, more.length ? { name: first, id: null } : { name: first, id: `id-${f}` })
      }
      return json(route, 200, [...names.values()].slice(body.offset ?? 0, (body.offset ?? 0) + (body.limit ?? 100)))
    }
    if (method === 'DELETE' && (m = path.match(/^object\/([^/]+)$/))) {
      const bucket = m[1]; const prefixes: string[] = body.prefixes ?? []
      this.removedFiles.push({ bucket, paths: prefixes })
      this.storage[bucket] = (this.storage[bucket] ?? []).filter(f => !prefixes.includes(f))
      return json(route, 200, prefixes.map(name => ({ name, bucket_id: bucket })))
    }
    if (method === 'POST' && (m = path.match(/^object\/sign\/([^/]+)\/(.+)$/))) {
      // La política de lectura del depósito de archivos: la fila decide (el cliente, lo suyo; su entrenador, solo lo verificado o enviado; nadie más)
      if (m[1] === BUCKET_ARCHIVOS) {
        const yo = subOf(req)
        const rutaFirmada = decodeURIComponent(m[2])
        const fila = this.rows('archivos_cliente').find(x => x.ruta === rutaFirmada)
        const cliente = fila && this.rows('clientes').find(c => c.id === fila.client_id)
        const propio = !!cliente && cliente.auth_user_id === yo
        const suyo = !!cliente && cliente.trainerId === yo && ['verificado', 'enviado'].includes(fila!.estado)
        if (!propio && !suyo) return json(route, 400, { statusCode: '404', error: 'not_found', message: 'Object not found' })
      }
      // supabase-js pide la descarga como adjunto con ?download=<nombre>
      const descarga = typeof body?.download === 'string' ? `&download=${encodeURIComponent(body.download)}` : ''
      return json(route, 200, { signedURL: `/object/sign/${m[1]}/${m[2]}?token=e2e${descarga}` })
    }
    // Lectura de un fichero con la URL firmada (con su token) → una imagen de 1×1. Una lectura pública
    // se registra aparte y falla: los buckets de fotos y vídeos son privados.
    if (method === 'GET' && (m = path.match(/^object\/sign\/([^/?]+)\/([^?]+)/))) {
      this.signedReads.push(`${m[1]}/${decodeURIComponent(m[2])}`)
      const guardado = this.blobs[`${m[1]}/${decodeURIComponent(m[2])}`]
      if (guardado) {
        const nombre = new URL(req.url()).searchParams.get('download')
        return route.fulfill({ status: 200, headers: { ...CORS, 'content-type': 'application/octet-stream', ...(nombre ? { 'content-disposition': `attachment; filename="${encodeURIComponent(nombre)}"` } : {}) }, body: guardado })
      }
      return route.fulfill({ status: 200, headers: { ...CORS, 'content-type': 'image/png' }, body: PIXEL })
    }
    if (method === 'GET' && (m = path.match(/^object\/public\/([^/?]+)\/([^?]+)/))) {
      this.publicReads.push(`${m[1]}/${decodeURIComponent(m[2])}`)
      return json(route, 400, { message: 'Bucket no público' })
    }
    // Subida: POST (o PUT con upsert) a object/<bucket>/<ruta>
    if ((method === 'POST' || method === 'PUT') && (m = path.match(/^object\/(?!list\/|sign\/|public\/)([^/]+)\/(.+)$/))) {
      const bucket = m[1]; const file = decodeURIComponent(m[2])
      // La política del depósito de archivos de cuestionarios: solo se sube sobre una ruta que ese cliente tiene RESERVADA, y no se sobrescribe
      if (bucket === BUCKET_ARCHIVOS) {
        const fila = this.rows('archivos_cliente').find(x => x.ruta === file && x.estado === 'reservado')
        const cliente = fila && this.rows('clientes').find(c => c.id === fila.client_id && c.auth_user_id === subOf(req) && !c.archived_at)
        if (!cliente) return json(route, 403, { statusCode: '403', error: 'Unauthorized', message: 'new row violates row-level security policy' })
        if (this.blobs[`${bucket}/${file}`] || method === 'PUT') return json(route, 409, { statusCode: '409', error: 'Duplicate', message: 'The resource already exists' })
        const { bytes, mime } = archivoDeMultipart(req.postDataBuffer(), req.headers()['content-type'] || '')
        // El depósito solo deja pasar los tipos admitidos, según el tipo de la parte del formulario (que es el del archivo, no el de las opciones de subida)
        if (!TIPOS_ADMITIDOS.includes(mime)) return json(route, 415, { statusCode: '415', error: 'invalid_mime_type', message: `mime type ${mime || '(vacío)'} is not supported` })
        if (bytes.length > MAX_BYTES) return json(route, 413, { statusCode: '413', error: 'Payload too large', message: 'The object exceeded the maximum allowed size' })
        this.blobs[`${bucket}/${file}`] = bytes
      }
      this.uploads.push({ bucket, path: file, bytes: req.postDataBuffer()?.length ?? 0 })
      const lista = (this.storage[bucket] ??= [])
      if (!lista.includes(file)) lista.push(file)
      return json(route, 200, { Key: `${bucket}/${file}`, Id: `id-${file}` })
    }
    this.unhandled.push(`${method} /storage/v1/${path}`)
    return json(route, 404, { message: 'storage no simulado' })
  }
}
