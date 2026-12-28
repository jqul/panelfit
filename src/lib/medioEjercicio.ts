// Qué vídeos tiene un ejercicio y cómo se enseñan al cliente. Lógica pura (sin React ni red).
//
// De dónde salen los vídeos: el entrenador pega un enlace de YouTube o sube un fichero a su biblioteca (queda en el depósito
// público `trainer-videos`). Los enlaces los escribe una persona, así que aquí se filtran: solo http(s), nunca `javascript:`
// ni nada raro que acabe en un href. No hay vídeos «comunes» de PanelFit (aún): lo que se enseña es lo que puso el entrenador.

export type VideoEjercicio =
  | { tipo: 'youtube'; url: string; id: string }
  | { tipo: 'archivo'; url: string }   // fichero de vídeo que el navegador puede reproducir dentro de la app
  | { tipo: 'enlace'; url: string }    // cualquier otra web (Vimeo, Instagram…): no se puede incrustar, se abre fuera

export function idYoutube(url: string): string | null {
  const m = url?.match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([a-zA-Z0-9_-]{11})/)
  return m ? m[1] : null
}

const EXTENSION_VIDEO = /\.(mp4|webm|mov|m4v|ogv)$/i

/** Clasifica un enlace de vídeo. `null` si está vacío o no es una dirección http(s) válida. */
export function clasificarVideo(url: string | undefined | null): VideoEjercicio | null {
  const limpio = (url ?? '').trim()
  if (!limpio) return null
  let u: URL
  try { u = new URL(limpio) } catch { return null }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null
  const id = idYoutube(limpio)
  if (id && /(^|\.)(youtube\.com|youtube-nocookie\.com|youtu\.be)$/i.test(u.hostname)) return { tipo: 'youtube', url: limpio, id }
  if (EXTENSION_VIDEO.test(u.pathname) || u.pathname.includes('/storage/v1/object/public/')) return { tipo: 'archivo', url: limpio }
  return { tipo: 'enlace', url: limpio }
}

/** Los vídeos del ejercicio sin repetidos ni enlaces inválidos; el principal (`videoUrl`) primero. */
export function videosDeEjercicio(ex: { videoUrl?: string; videoUrls?: string[] }): VideoEjercicio[] {
  const vistos = new Set<string>()
  const out: VideoEjercicio[] = []
  for (const u of [ex.videoUrl, ...(ex.videoUrls ?? [])]) {
    const v = clasificarVideo(u)
    if (!v || vistos.has(v.url)) continue
    vistos.add(v.url)
    out.push(v)
  }
  return out
}

/** Fotograma de portada de un vídeo de YouTube (el más pequeño sirve para miniaturas). */
export function portadaYoutube(id: string, grande = false): string {
  return `https://img.youtube.com/vi/${id}/${grande ? 'mqdefault' : 'default'}.jpg`
}

/**
 * ¿Se abre fuera de la app? Los enlaces que no se pueden incrustar sí. Los de YouTube, en móvil: se abre la app de YouTube
 * (es lo que había y no se ha podido comprobar en un móvil real que la incrustación funcione igual de bien dentro de la app).
 */
export function seAbreFuera(v: VideoEjercicio, movil: boolean): boolean {
  return v.tipo === 'enlace' || (v.tipo === 'youtube' && movil)
}

/** Texto para lectores de pantalla: «Ver vídeo de Press banca» o, si hay varios, «Ver vídeo 2 de Press banca». */
export function etiquetaVideo(nombre: string, indice: number, total: number): string {
  return total > 1 ? `Ver vídeo ${indice + 1} de ${nombre}` : `Ver vídeo de ${nombre}`
}
