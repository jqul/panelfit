import { describe, it, expect } from 'vitest'
import { claveNombre, construirIndice, buscarIdImagen, urlsImagen, VERSION_IMAGENES } from './imagenesEjercicio'
import { IMAGENES_POR_ID } from './imagenesEjercicioMapa'

const indice = construirIndice(IMAGENES_POR_ID)

describe('claveNombre', () => {
  it('quita acentos, mayúsculas y signos', () => {
    expect(claveNombre('Jalón al pecho (polea)')).toBe('jalon al pecho polea')
    expect(claveNombre('  Press   BANCA ')).toBe('press banca')
    expect(claveNombre('Banca parada 3"')).toBe('banca parada 3')
  })
})

describe('urlsImagen', () => {
  it('apunta a la versión fijada y escapa el id', () => {
    const [a, b] = urlsImagen('Barbell_Squat')
    expect(a).toBe(`https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@${VERSION_IMAGENES}/exercises/Barbell_Squat/0.jpg`)
    expect(b.endsWith('/Barbell_Squat/1.jpg')).toBe(true)
    expect(urlsImagen('Palms-Up Test')[0]).toContain('Palms-Up%20Test')
  })
  it('no usa nunca las previsualizaciones de MoveKit (marca de agua, solo para desarrollo)', () => {
    expect(urlsImagen('X')[0]).not.toContain('movekit')
  })
})

describe('buscarIdImagen (con la tabla real)', () => {
  it('encuentra nombres de la biblioteca sin importar acentos ni mayúsculas', () => {
    expect(buscarIdImagen('Jalón al pecho', indice)).toBe('Wide-Grip_Lat_Pulldown')
    expect(buscarIdImagen('jalon al pecho', indice)).toBe('Wide-Grip_Lat_Pulldown')
    expect(buscarIdImagen('Face pull', indice)).toBe('Face_Pull')
  })

  it('llega al ejercicio base con los calificativos que se ponen en los planes', () => {
    expect(buscarIdImagen('Press banca pesado', indice)).toBe('Barbell_Bench_Press_-_Medium_Grip')
    expect(buscarIdImagen('Banca ligero', indice)).toBe('Barbell_Bench_Press_-_Medium_Grip')
    expect(buscarIdImagen('Banca parada 3"', indice)).toBe('Barbell_Bench_Press_-_Medium_Grip')
    expect(buscarIdImagen('Sentadilla pesada', indice)).toBe('Barbell_Squat')
    expect(buscarIdImagen('Sentadilla tempo', indice)).toBe('Barbell_Squat')
    expect(buscarIdImagen('Sentadilla (65%)', indice)).toBe('Barbell_Squat')
  })

  it('ignora lo que va detrás de « · » o « — »', () => {
    expect(buscarIdImagen('Peso muerto · series de bajada', indice)).toBe('Barbell_Deadlift')
    expect(buscarIdImagen('Press banca pesado — AMRAP', indice)).toBe('Barbell_Bench_Press_-_Medium_Grip')
    expect(buscarIdImagen('Sentadilla pesada · preparación', indice)).toBe('Barbell_Squat')
  })

  it('distingue variantes que no son el mismo ejercicio', () => {
    expect(buscarIdImagen('Peso muerto rumano', indice)).toBe('Romanian_Deadlift')
    expect(buscarIdImagen('Peso muerto déficit', indice)).toBe('Deficit_Deadlift')
    expect(buscarIdImagen('Press banca inclinado', indice)).toBe('Barbell_Incline_Bench_Press_-_Medium_Grip')
    expect(buscarIdImagen('Press inclinado con mancuernas', indice)).toBe('Incline_Dumbbell_Press')
  })

  it('no inventa: sin cruce fiable devuelve null', () => {
    expect(buscarIdImagen('Pista: 4 × 400 m · rec 100 m andando', indice)).toBeNull()
    expect(buscarIdImagen('Sentadilla con mochila', indice)).toBeNull()
    expect(buscarIdImagen('Curl 21', indice)).toBeNull() // un número suelto sin calificativo no se quita
    expect(buscarIdImagen('Biceps', indice)).toBeNull()
    expect(buscarIdImagen('', indice)).toBeNull()
  })
})

describe('tabla de cruces', () => {
  it('cada nombre está normalizado y no apunta a dos ids', () => {
    const vistos = new Map<string, string>()
    for (const [id, nombres] of Object.entries(IMAGENES_POR_ID)) {
      for (const n of nombres) {
        expect(claveNombre(n)).toBe(n)
        expect(vistos.get(n) ?? id).toBe(id)
        vistos.set(n, id)
      }
    }
  })
  it('los ids tienen el formato de carpeta de free-exercise-db', () => {
    for (const id of Object.keys(IMAGENES_POR_ID)) expect(id).toMatch(/^[A-Za-z0-9_\-()]+$/)
  })
})
