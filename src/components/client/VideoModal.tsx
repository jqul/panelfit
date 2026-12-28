import { useEffect, useRef, useState } from 'react'
import { X, ExternalLink, RotateCcw } from 'lucide-react'
import { clasificarVideo } from '../../lib/medioEjercicio'

interface Props {
  url: string
  label?: string
  /** Foto que se ve mientras el vídeo no ha cargado (solo para ficheros de vídeo) */
  poster?: string
  onClose: () => void
}

/**
 * Reproductor de un vídeo de ejercicio, a pantalla completa. Se abre porque la persona lo ha pedido (no hay vídeos que
 * carguen solos). Los enlaces que no se pueden incrustar y YouTube en móvil se abren fuera, antes de llegar aquí
 * (`useVideoEjercicio`): este componente solo pinta lo que se reproduce dentro de la app.
 */
export function VideoModal({ url, label, poster, onClose }: Props) {
  const v = clasificarVideo(url)
  const cerrarRef = useRef<HTMLButtonElement>(null)
  const dialogoRef = useRef<HTMLDivElement>(null)

  // Escape cierra, el foco entra al diálogo y vuelve a quien lo abrió al cerrar
  useEffect(() => {
    const previo = document.activeElement as HTMLElement | null
    cerrarRef.current?.focus()
    // En captura y cortando el evento: si el vídeo se abrió desde una ventana (la ficha), Escape cierra solo el vídeo
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose() } }
    // El foco se queda dentro: Tab y Mayús+Tab dan la vuelta entre los controles del diálogo
    const atrapar = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return
      const raiz = dialogoRef.current
      if (!raiz) return
      const foco = Array.from(raiz.querySelectorAll<HTMLElement>('button, a[href], video[controls], [tabindex]:not([tabindex="-1"])'))
        .filter(el => !(el as HTMLButtonElement).disabled)
      if (!foco.length) return
      const primero = foco[0], ultimo = foco[foco.length - 1]
      const activo = document.activeElement
      if (!raiz.contains(activo)) { e.preventDefault(); primero.focus() }
      else if (e.shiftKey && activo === primero) { e.preventDefault(); ultimo.focus() }
      else if (!e.shiftKey && activo === ultimo) { e.preventDefault(); primero.focus() }
    }
    // Lo de debajo (la página y, si se abrió desde la ficha, la ficha) deja de ser alcanzable con el teclado y con
    // el lector de pantalla. Cubre también el iframe de YouTube, cuyas teclas no se pueden interceptar desde aquí.
    let raizPortal: HTMLElement | null = dialogoRef.current
    while (raizPortal && raizPortal.parentElement !== document.body) raizPortal = raizPortal.parentElement
    const bloqueados: Element[] = []
    for (const hijo of Array.from(document.body.children)) {
      if (hijo === raizPortal || hijo.hasAttribute('inert') || /^(SCRIPT|STYLE|LINK)$/.test(hijo.tagName)) continue
      hijo.setAttribute('inert', '')
      bloqueados.push(hijo)
    }
    document.addEventListener('keydown', tecla, true)
    document.addEventListener('keydown', atrapar, true)
    return () => {
      document.removeEventListener('keydown', tecla, true)
      document.removeEventListener('keydown', atrapar, true)
      // Solo se devuelve lo que se bloqueó aquí: así una ficha que ya estaba bloqueada por otro motivo no se toca
      for (const el of bloqueados) el.removeAttribute('inert')
      previo?.focus?.()
    }
  }, [onClose])

  return (
    <div ref={dialogoRef} role="dialog" aria-modal="true" aria-label={label || 'Técnica del ejercicio'}
      className="fixed inset-0 z-[100] flex flex-col bg-black"
      style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}>

      <div className="flex items-center justify-between px-4 py-3 flex-shrink-0">
        <p className="text-white/60 text-sm truncate flex-1 mr-2">{label || 'Técnica del ejercicio'}</p>
        <button ref={cerrarRef} onClick={onClose} aria-label="Cerrar"
          className="w-11 h-11 rounded-full bg-white/10 flex items-center justify-center flex-shrink-0">
          <X className="w-5 h-5 text-white" />
        </button>
      </div>

      <div className="flex-1 flex items-center justify-center px-4">
        {v?.tipo === 'youtube' ? (
          <div className="w-full rounded-2xl overflow-hidden" style={{ aspectRatio: '16/9', maxHeight: '70vh' }}>
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${v.id}?autoplay=1&playsinline=1&rel=0&modestbranding=1`}
              className="w-full h-full" style={{ border: 'none' }}
              allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen title={label ? `Vídeo: ${label}` : 'Vídeo del ejercicio'} />
          </div>
        ) : v?.tipo === 'archivo' ? (
          <ReproductorArchivo url={v.url} poster={poster} />
        ) : (
          <p role="alert" className="text-white/80 text-sm text-center">No se puede reproducir este enlace dentro de la app.</p>
        )}
      </div>

      <div className="flex-shrink-0 py-4 flex items-center justify-center gap-6">
        {v && (
          <a href={v.url} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1.5 text-white/60 text-xs underline underline-offset-2">
            <ExternalLink className="w-3.5 h-3.5" /> {v.tipo === 'youtube' ? 'Abrir en YouTube' : 'Abrir en otra pestaña'}
          </a>
        )}
        <button onClick={onClose} className="text-white/40 text-xs">Cerrar</button>
      </div>
    </div>
  )
}

/**
 * Un fichero de vídeo propio. No empieza a bajar nada hasta que se abre (solo los metadatos), no depende de que el navegador
 * permita el autoarranque (tiene controles) y si falla enseña por qué y qué hacer, en vez de quedarse en negro.
 */
function ReproductorArchivo({ url, poster }: { url: string; poster?: string }) {
  const [estado, setEstado] = useState<'cargando' | 'listo' | 'error'>('cargando')
  const [intento, setIntento] = useState(0)
  const ref = useRef<HTMLVideoElement>(null)

  const reintentar = () => { setEstado('cargando'); setIntento(n => n + 1) }

  return (
    <div className="w-full max-w-3xl">
      {estado === 'error' ? (
        <div role="alert" className="rounded-2xl bg-white/10 px-5 py-8 text-center text-white space-y-3">
          <p className="text-sm font-semibold">No se ha podido cargar el vídeo.</p>
          <p className="text-xs text-white/70">Puede que la conexión haya fallado o que tu dispositivo no admita este formato.</p>
          <div className="flex items-center justify-center gap-3 pt-1">
            <button onClick={reintentar} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white text-ink text-sm font-semibold">
              <RotateCcw className="w-4 h-4" /> Reintentar
            </button>
          </div>
        </div>
      ) : (
        <div className="relative">
          <video key={intento} ref={ref} src={url} poster={poster} controls playsInline preload="metadata"
            aria-label="Vídeo del ejercicio"
            onLoadedData={() => setEstado('listo')}
            onCanPlay={() => { ref.current?.play().catch(() => { /* sin autoarranque: la persona le da al play */ }) }}
            onError={() => setEstado('error')}
            className="w-full rounded-xl bg-black" style={{ maxHeight: '70vh' }} />
          {estado === 'cargando' && (
            <p role="status" className="absolute inset-x-0 bottom-3 text-center text-xs text-white/80 pointer-events-none">Cargando vídeo…</p>
          )}
        </div>
      )}
    </div>
  )
}
