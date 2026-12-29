import { describe, it, expect } from 'vitest'
import { readdirSync } from 'node:fs'
import { claveNombre, construirIndice, construirIndiceConManiquies, buscarIdImagen, esManiqui, urlsImagen, VERSION_IMAGENES } from './imagenesEjercicio'
import { MANIQUI_POR_FOTO, MANIQUI_POR_NOMBRE } from './maniquiesEjercicioMapa'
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

describe('maniquíes', () => {
  const conManiquies = construirIndiceConManiquies(IMAGENES_POR_ID, MANIQUI_POR_FOTO, MANIQUI_POR_NOMBRE)
  const buscar = (n: string) => buscarIdImagen(n, conManiquies)
  const usados = new Set([...Object.values(MANIQUI_POR_FOTO), ...Object.values(MANIQUI_POR_NOMBRE)].filter((x): x is string => !!x))

  it('el maniquí va por delante de la foto, también con los calificativos de los planes', () => {
    expect(esManiqui(buscar('Press banca')!)).toBe(true)
    expect(buscar('Press banca pesado')).toBe(buscar('Press banca'))
    expect(urlsImagen(buscar('Press banca')!)[0]).toMatch(/^\/ejercicios\/[a-z0-9-]+\.webp$/)
    expect(urlsImagen(buscar('Press banca')!)[1]).toMatch(/^\/ejercicios\/[a-z0-9-]+-anim\.webp$/)
  })
  it('sin maniquí queda la foto, y sin ninguna de las dos, nada', () => {
    expect(buscar('Peso muerto déficit')).toBe('Deficit_Deadlift')
    expect(buscar('Sentadilla con mochila')).toBeNull()
  })
  it('ningún nombre con foto se queda sin imagen por añadir los maniquíes', () => {
    for (const nombre of indice.keys()) expect(conManiquies.has(nombre), nombre).toBe(true)
  })
  it('un null explícito conserva la foto en vez de heredar el maniquí de su grupo', () => {
    const i = construirIndiceConManiquies({ Foto: ['a', 'b'] }, { Foto: 'x' }, { b: null })
    expect([i.get('a'), i.get('b')]).toEqual(['maniqui:x', 'Foto'])
  })
  it('las claves están normalizadas y las fotos de la tabla existen', () => {
    for (const n of Object.keys(MANIQUI_POR_NOMBRE)) expect(claveNombre(n)).toBe(n)
    for (const f of Object.keys(MANIQUI_POR_FOTO)) expect(IMAGENES_POR_ID).toHaveProperty([f])
  })
  it('cada maniquí tiene sus dos ficheros, no sobra ninguno y van con su licencia', () => {
    const esperados = [...usados].flatMap(id => [`${id}.webp`, `${id}-anim.webp`]).concat('LICENCIAS.txt').sort()
    expect(readdirSync('public/ejercicios').sort()).toEqual(esperados)
  })
  it('no se cuelan los cuatro descartados por su técnica', () => {
    for (const id of ['barbell-hack-squat', 'band-squat', 'sumo-deadlift', 'deficit-deadlift']) expect(usados.has(id)).toBe(false)
  })
})
