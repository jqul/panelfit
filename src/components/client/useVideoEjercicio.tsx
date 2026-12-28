import { lazy, Suspense, useCallback, useState } from 'react'
import { createPortal } from 'react-dom'
import { clasificarVideo, seAbreFuera } from '../../lib/medioEjercicio'

// El reproductor solo se descarga cuando alguien pide un vídeo: no pesa en el arranque del cliente.
const VideoModal = lazy(() => import('./VideoModal').then(m => ({ default: m.VideoModal })))

const esMovil = () => typeof navigator !== 'undefined' && /android|iphone|ipad|ipod/i.test(navigator.userAgent)

/**
 * Abrir el vídeo de un ejercicio. La decisión (dentro de la app o fuera) se toma en el propio toque, no al pintar:
 * así el navegador lo ve como un gesto de la persona y no bloquea la ventana nueva.
 * Devuelve `abrir` y el `modal` que hay que pintar en algún sitio del componente.
 */
export function useVideoEjercicio() {
  const [abierto, setAbierto] = useState<{ url: string; label: string; poster?: string } | null>(null)
  const cerrar = useCallback(() => setAbierto(null), [])

  const abrir = useCallback((url: string, label: string, poster?: string) => {
    const v = clasificarVideo(url)
    if (!v) return
    if (seAbreFuera(v, esMovil())) { window.open(v.url, '_blank', 'noopener,noreferrer'); return }
    setAbierto({ url: v.url, label, poster })
  }, [])

  // En el `body`: dentro de la pantalla, la cabecera de la app (z-20) lo tapaba y no se podía llegar al botón de cerrar
  const modal = abierto
    ? createPortal(<Suspense fallback={null}><VideoModal url={abierto.url} label={abierto.label} poster={abierto.poster} onClose={cerrar} /></Suspense>, document.body)
    : null
  return { abrir, modal }
}
