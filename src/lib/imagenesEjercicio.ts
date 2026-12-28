// Imágenes de ejercicios: maniquíes 3D propios de la app (public/ejercicios) y, donde no hay, fotos. Las fotos son las de free-exercise-db (https://github.com/yuhonas/free-exercise-db, licencia Unlicense =
// dominio público, sin obligación de atribución). Cada ejercicio trae dos fotos: posición inicial y final.
//
// Se sirven desde jsDelivr fijadas a una versión concreta del repositorio, para que no cambien (ni desaparezcan) sin
// que nos enteremos. No se copian a nuestro almacenamiento: son ~900 ejercicios x 2 fotos y nadie las necesita offline.
// Importante: NO usar las imágenes ni los vídeos de MoveKit (previews.movekit.com): llevan marca de agua y su licencia
// solo permite desarrollo y pruebas, no producción (solo sus datos son CC BY 4.0). Se retiró la integración entera; la
// prueba e2e sin-movekit falla si alguna pantalla vuelve a pedirles algo.

export const VERSION_IMAGENES = 'a304abf2afcf2d2e89db658431f2a1ae52b5ebf1'
const BASE = `https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@${VERSION_IMAGENES}/exercises`

/** Minúsculas, sin acentos y solo letras, números y espacios: «Jalón al pecho (polea)» → «jalon al pecho polea». */
export function claveNombre(nombre: string): string {
  return nombre.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()
}

// Los maniquíes 3D comparten el mismo buscador que las fotos: su id lleva este prefijo. Así cualquier pantalla que enseñe
// la primera imagen de `urlsImagen` como miniatura los enseña sin saber que existen.
const PREFIJO_MANIQUI = 'maniqui:'
export const esManiqui = (id: string) => id.startsWith(PREFIJO_MANIQUI)

/**
 * Las dos imágenes del ejercicio. Foto de free-exercise-db: posición inicial y final. Maniquí: la miniatura fija (~2,5 kB)
 * y la animada (~100 kB, solo para la ficha), servidas desde nuestro dominio.
 */
export function urlsImagen(id: string): [string, string] {
  if (esManiqui(id)) {
    const base = `/ejercicios/${encodeURIComponent(id.slice(PREFIJO_MANIQUI.length))}`
    return [`${base}.webp`, `${base}-anim.webp`]
  }
  const carpeta = encodeURIComponent(id)
  return [`${BASE}/${carpeta}/0.jpg`, `${BASE}/${carpeta}/1.jpg`]
}

/** Índice nombre normalizado → id, a partir de la tabla agrupada por id. */
export function construirIndice(porId: Record<string, string[]>): Map<string, string> {
  const indice = new Map<string, string>()
  for (const [id, nombres] of Object.entries(porId)) for (const n of nombres) indice.set(claveNombre(n), id)
  return indice
}

/** Índice nombre → imagen: el maniquí si el ejercicio lo tiene y, si no, su foto. */
export function construirIndiceConManiquies(fotos: Record<string, string[]>, porFoto: Record<string, string>, porNombre: Record<string, string | null>): Map<string, string> {
  const indice = construirIndice(fotos)
  for (const [nombre, foto] of indice) if (porFoto[foto] && !(nombre in porNombre)) indice.set(nombre, PREFIJO_MANIQUI + porFoto[foto])
  for (const [nombre, maniqui] of Object.entries(porNombre)) if (maniqui) indice.set(claveNombre(nombre), PREFIJO_MANIQUI + maniqui)
  return indice
}

// Calificativos que los entrenadores añaden a un ejercicio sin cambiar cuál es («Press banca pesado», «Banca parada 3"»):
// la foto es la del ejercicio base.
const CALIFICATIVOS = new Set([
  'pesado', 'pesada', 'ligero', 'ligera', 'parada', 'parado', 'pausa', 'pausado', 'pausada', 'tempo', 'amrap', 'top', 'set',
  'preparacion', 'calentamiento', 'tecnica', 'explosivo', 'explosiva', 'lento', 'lenta', 'rapido', 'rapida',
])

/**
 * Id de la foto de un ejercicio por su nombre, o null si no hay una fiable (mejor ninguna que una equivocada).
 * Primero el nombre tal cual; después, sin lo que viene tras « · », « — » o un paréntesis («Peso muerto · series de
 * bajada», «Sentadilla (65%)») y sin calificativos y números sueltos que los acompañan.
 */
export function buscarIdImagen(nombre: string, indice: Map<string, string>): string | null {
  const completo = claveNombre(nombre)
  if (!completo) return null
  const exacto = indice.get(completo)
  if (exacto) return exacto

  const base = nombre.split(/\s[·—–-]\s|\(/)[0]
  const clave = claveNombre(base)
  if (clave && clave !== completo) {
    const alVer = indice.get(clave)
    if (alVer) return alVer
  }
  const palabras = (clave || completo).split(' ')
  const sinCalificativos = palabras.filter(p => !CALIFICATIVOS.has(p))
  if (sinCalificativos.length === palabras.length) return null // no había calificativos: no se adivina
  // los números sueltos («3» de «parada 3"») solo se quitan si había un calificativo con ellos
  const limpio = sinCalificativos.filter(p => !/^\d+$/.test(p)).join(' ')
  return limpio ? indice.get(limpio) ?? null : null
}
