import { describe, expect, it } from 'vitest'
import { movekitEnPanel, movekitParaCliente, urlsMovekit } from './imagenesMovekit'
import { MOVEKIT_POR_SLUG } from './imagenesMovekitMapa'
import { buscarIdImagen, claveNombre, construirIndice } from './imagenesEjercicio'

describe('urlsMovekit', () => {
  it('apunta al vídeo y a la miniatura del ejercicio', () => {
    expect(urlsMovekit('barbell-bench-press')).toEqual({
      video: 'https://previews.movekit.com/exercises/barbell-bench-press/video.mp4',
      poster: 'https://previews.movekit.com/exercises/barbell-bench-press/poster-thumb.webp',
    })
  })
  it('escapa lo que no sea un slug normal', () => {
    expect(urlsMovekit('a/b?c').video).toBe('https://previews.movekit.com/exercises/a%2Fb%3Fc/video.mp4')
  })
})

describe('interruptor del perfil', () => {
  it('sin interruptor (o con una forma rara) está apagado para todos', () => {
    for (const p of [undefined, null, {}, { movekit: null }, { movekit: true }, { movekit: 'si' }, { movekit: [] }, 'x', 3]) {
      expect(movekitEnPanel(p)).toBe(false)
      expect(movekitParaCliente(p, 'c1')).toBe(false)
    }
  })
  it('el panel solo se enciende con «entrenador: true» exacto', () => {
    expect(movekitEnPanel({ movekit: { entrenador: true } })).toBe(true)
    expect(movekitEnPanel({ movekit: { entrenador: 'true' } })).toBe(false)
    expect(movekitEnPanel({ movekit: { clientes: ['c1'] } })).toBe(false)
  })
  it('un cliente solo ve los vídeos si está nombrado', () => {
    const p = { movekit: { entrenador: true, clientes: ['c1', 7, '', null] } }
    expect(movekitParaCliente(p, 'c1')).toBe(true)
    expect(movekitParaCliente(p, 'c2')).toBe(false)
    expect(movekitParaCliente(p, undefined)).toBe(false)
    expect(movekitParaCliente({ movekit: { entrenador: true } }, 'c1')).toBe(false)
  })
})

describe('tabla de cruces con MoveKit', () => {
  const indice = construirIndice(MOVEKIT_POR_SLUG)
  it('encuentra el vídeo de los ejercicios de siempre, con y sin calificativos', () => {
    expect(buscarIdImagen('Press banca', indice)).toBe('barbell-bench-press')
    expect(buscarIdImagen('Banca parada 3"', indice)).toBe('barbell-bench-press')
    expect(buscarIdImagen('Sentadilla pesada · series de bajada', indice)).toBe('barbell-squat')
    expect(buscarIdImagen('Jalon al pecho', indice)).toBe('wide-grip-lat-pulldown')
    expect(buscarIdImagen('Peso muerto rumano', indice)).toBe('barbell-romanian-deadlift')
  })
  it('no confunde variantes ni inventa vídeo para lo genérico', () => {
    expect(buscarIdImagen('Peso muerto rumano', indice)).not.toBe(buscarIdImagen('Peso muerto', indice))
    expect(buscarIdImagen('Biceps', indice)).toBeNull()
    expect(buscarIdImagen('Triceps', indice)).toBeNull()
    expect(buscarIdImagen('Curl con barra Z', indice)).toBeNull()
    expect(buscarIdImagen('Pista: 4 × 400 m · rec 100 m andando', indice)).toBeNull()
  })
  it('las claves están normalizadas, son slugs válidos y ningún nombre sirve a dos vídeos', () => {
    const vistos = new Map<string, string>()
    for (const [slug, nombres] of Object.entries(MOVEKIT_POR_SLUG)) {
      expect(slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/)
      for (const n of nombres) {
        expect(n).toBe(claveNombre(n))
        expect(vistos.get(n) ?? slug).toBe(slug)
        vistos.set(n, slug)
      }
    }
  })
})
