import { describe, it, expect } from 'vitest'
import { semanaResumen, fraseSemana, fraseRacha, fraseAdherencia, tendenciaFuerza, nombreDePila, nombreParaMensaje, celebraciones, mensajeGuardado, fraseRachaAlTerminar, semanasCompletasSeguidas } from './hoyResumen'
import type { TrainingLogs } from '../types'

const ej = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `E${i}`, sets: '3x5', weight: '', isMain: false, comment: '' }))
const plan = { weeks: [{ label: 'Semana 1', rpe: '', isCurrent: true, days: [
  { title: 'LUNES', focus: '', exercises: ej(2) },
  { title: 'MARTES — sin sesión', focus: '', exercises: [] }, // vacío a propósito: no cuenta
  { title: 'JUEVES', focus: '', exercises: ej(2) },
  { title: 'VIERNES', focus: '', exercises: ej(1) },
] }] }
const hecho = (...claves: string[]): TrainingLogs => Object.fromEntries(claves.map(k => [k, { sets: {}, done: true }]))

describe('resumen de la semana', () => {
  it('cuenta las sesiones previstas (sin los días vacíos) y las cerradas', () => {
    expect(semanaResumen(plan, {}, 0)).toEqual({ hechas: 0, previstas: 3 })
    expect(semanaResumen(plan, hecho('ex_w0_d0_r0', 'ex_w0_d0_r1'), 0)).toEqual({ hechas: 1, previstas: 3 })
    expect(semanaResumen(plan, hecho('ex_w0_d0_r0'), 0).hechas).toBe(0) // a medias no cuenta
  })

  it('una sesión dada por terminada con ejercicios sin hacer cuenta como cerrada', () => {
    const logs: TrainingLogs = { ...hecho('ex_w0_d0_r0'), finished_w0_d0: { sets: {}, done: false, sessionFinished: true } }
    expect(semanaResumen(plan, logs, 0).hechas).toBe(1)
  })

  it('una semana que no existe no rompe nada', () => {
    expect(semanaResumen(plan, {}, 7)).toEqual({ hechas: 0, previstas: 0 })
    expect(semanaResumen({ weeks: [] }, {}, 0)).toEqual({ hechas: 0, previstas: 0 })
  })

  it('la frase anima y nunca reprocha', () => {
    expect(fraseSemana(0, 0)).toBeNull()
    expect(fraseSemana(3, 3)).toEqual({ texto: 'Semana completada. Buen trabajo.', tono: 'ok' })
    expect(fraseSemana(4, 3)?.tono).toBe('ok')
    expect(fraseSemana(2, 3)?.texto).toBe('Has hecho 2 de 3. Te falta 1 para cerrar la semana.')
    expect(fraseSemana(1, 4)?.texto).toBe('Has hecho 1 de 4 esta semana')
    expect(fraseSemana(0, 4)?.texto).toBe('4 sesiones esta semana')
    expect(fraseSemana(0, 1)?.texto).toBe('Una sesión esta semana')
  })
})

describe('frases de las métricas', () => {
  it('racha', () => {
    expect(fraseRacha(0).texto).toBe('Empieza hoy')
    expect(fraseRacha(1).texto).toBe('1 día')
    expect(fraseRacha(2)).toEqual({ texto: '2 días seguidos', tono: 'neutro' })
    expect(fraseRacha(4)).toEqual({ texto: '4 días seguidos', tono: 'ok' })
  })

  it('adherencia, de menos a más, con un tono de ánimo', () => {
    expect(fraseAdherencia(null).texto).toBe('Aún sin datos')
    expect(fraseAdherencia(100)).toEqual({ texto: 'Muy bien', tono: 'ok' })
    expect(fraseAdherencia(85).texto).toBe('Muy bien')
    expect(fraseAdherencia(84).texto).toBe('Bien')
    expect(fraseAdherencia(60).texto).toBe('Bien')
    expect(fraseAdherencia(59)).toEqual({ texto: 'A mejorar', tono: 'atencion' })
    expect(fraseAdherencia(29).texto).toBe('Vamos a por ello')
    expect(fraseAdherencia(0).texto).toBe('Vamos a por ello')
  })

  it('fuerza: flecha y palabra', () => {
    expect(tendenciaFuerza(null).flecha).toBe('↔')
    expect(tendenciaFuerza(0.4)).toEqual({ flecha: '↔', texto: 'Estable', tono: 'neutro' })
    expect(tendenciaFuerza(-0.9).flecha).toBe('↔')
    expect(tendenciaFuerza(6)).toEqual({ flecha: '↑', texto: 'Subiendo', tono: 'ok' })
    expect(tendenciaFuerza(-3)).toEqual({ flecha: '↓', texto: 'Bajando', tono: 'atencion' })
  })

  it('la racha al terminar: sin racha no hay frase, y los hitos tienen nombre', () => {
    expect(fraseRachaAlTerminar(0)).toBeNull()
    expect(fraseRachaAlTerminar(1)).toBeNull()
    expect(fraseRachaAlTerminar(3)).toBe('Racha de 3 días')
    expect(fraseRachaAlTerminar(7)).toBe('Una semana seguida. Eso es constancia.')
    expect(fraseRachaAlTerminar(14)).toBe('Dos semanas seguidas. Ya es un hábito.')
    expect(fraseRachaAlTerminar(30)).toBe('Un mes entero sin fallar. Enhorabuena.')
  })

  it('celebraciones: récord con nombre y kilos, semana cerrada y racha, en ese orden', () => {
    expect(celebraciones({ records: [], semanaCompleta: false, racha: 1 })).toEqual([])
    expect(celebraciones({ records: [{ name: 'Sentadilla', best: 102.5 }], semanaCompleta: true, racha: 4 })).toEqual([
      { icono: 'trofeo', texto: 'Récord nuevo en Sentadilla: 102,5 kg' },
      { icono: 'semana', texto: 'Semana completada. Buen trabajo.' },
      { icono: 'llama', texto: 'Racha de 4 días' },
    ])
    const varios = celebraciones({ records: [{ name: 'A', best: 1 }, { name: 'B', best: 2 }, { name: 'C', best: 3 }], semanaCompleta: false, racha: 0 })
    expect(varios).toEqual([{ icono: 'trofeo', texto: '3 récords nuevos: A y B…' }])
  })

  it('semanas completas seguidas: cuenta hacia atrás y se corta en la primera incompleta', () => {
    const una = (d: number) => ({ label: 'S', rpe: '', isCurrent: false, days: [{ title: 'L', focus: '', exercises: ej(1) }, { title: 'X', focus: '', exercises: ej(1) }].slice(0, d) })
    const tres = { weeks: [una(1), una(1), una(1)] }
    const logs = hecho('ex_w0_d0_r0', 'ex_w1_d0_r0', 'ex_w2_d0_r0')
    expect(semanasCompletasSeguidas(tres, logs, 2)).toBe(3)
    expect(semanasCompletasSeguidas(tres, hecho('ex_w0_d0_r0', 'ex_w2_d0_r0'), 2)).toBe(1) // la 1 falta: se corta ahí
    // la semana en curso aún no está completa: cuentan las anteriores
    expect(semanasCompletasSeguidas(tres, hecho('ex_w0_d0_r0', 'ex_w1_d0_r0'), 2)).toBe(2)
    expect(semanasCompletasSeguidas(tres, {}, 0)).toBe(0)
    expect(semanasCompletasSeguidas({ weeks: [] }, {}, 0)).toBe(0)
  })

  it('celebraciones: con 2 o más semanas seguidas lo dice', () => {
    expect(celebraciones({ records: [], semanaCompleta: true, racha: 0, semanasSeguidas: 3 })).toEqual([
      { icono: 'semana', texto: 'Semana completada: 3 semanas completas seguidas' },
    ])
    expect(celebraciones({ records: [], semanaCompleta: true, racha: 0, semanasSeguidas: 1 })[0].texto).toBe('Semana completada. Buen trabajo.')
  })

  it('nombre de pila', () => {
    expect(nombreDePila('Javier Quiñones')).toBe('Javier')
    expect(nombreDePila('  Ana  ')).toBe('Ana')
    expect(nombreDePila('')).toBe('')
    expect(nombreDePila(undefined)).toBe('')
  })

  it('nombre para un mensaje: respeta el nombre de pila compuesto si hay apellido aparte, y recorta si viene todo junto', () => {
    expect(nombreParaMensaje({ name: 'María José', surname: 'García' })).toBe('María José')
    expect(nombreParaMensaje({ name: 'María García', surname: '' })).toBe('María')
    expect(nombreParaMensaje({ name: ' Ana ' })).toBe('Ana')
    expect(nombreParaMensaje({ name: '', surname: 'Ruiz' })).toBe('')
    expect(nombreParaMensaje({})).toBe('')
  })
})

describe('récord con repeticiones', () => {
  it('el texto dice para cuántas repeticiones es el récord, si se sabe', () => {
    expect(celebraciones({ records: [{ name: 'Sentadilla', best: 102.5, reps: 5 }], semanaCompleta: false, racha: 0 })[0].texto).toBe('Récord nuevo en Sentadilla: 102,5 kg × 5')
  })
})

describe('mensajeGuardado', () => {
  it('solo dice que el entrenador la verá cuando no queda nada por subir', () => {
    expect(mensajeGuardado({ state: 'saved', pendingCount: 0 })).toEqual({ texto: 'Tu entrenador verá tu sesión.', pendiente: false })
    expect(mensajeGuardado({ state: 'idle', pendingCount: 0 }).pendiente).toBe(false)
    expect(mensajeGuardado(null).pendiente).toBe(false) // no se sabe: se queda el texto de siempre
  })
  it('subiendo, sin conexión o con cambios pendientes, no lo afirma', () => {
    expect(mensajeGuardado({ state: 'saving', pendingCount: 1 })).toEqual({ texto: 'Subiendo tu sesión…', pendiente: true })
    expect(mensajeGuardado({ state: 'offline', pendingCount: 2 }).texto).toContain('guardada en este dispositivo')
    expect(mensajeGuardado({ state: 'idle', pendingCount: 1 }).pendiente).toBe(true)
  })
  it('un error sin copia local pendiente no dice que esté guardada', () => {
    const e = mensajeGuardado({ state: 'error', pendingCount: 0 })
    expect(e.pendiente).toBe(true)
    expect(e.texto).not.toContain('guardada')
  })
})
