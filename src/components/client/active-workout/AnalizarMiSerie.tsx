import { lazy, Suspense, useRef, useState } from 'react'
import { Activity } from 'lucide-react'

// El motor de postura y el visor pesan: solo se bajan cuando el cliente pulsa el botón.
const AnalizarTecnica = lazy(() => import('../../shared/tecnica/AnalizarTecnica').then(m => ({ default: m.AnalizarTecnica })))

// El cliente analiza una serie suya en su móvil, solo si su entrenador lo activó (plan.tecnicaCliente). Sin `onGuardar`:
// el vídeo y el resultado se quedan en este dispositivo y no se envían a nadie. Para que lo vea el entrenador sigue
// existiendo «Pedir feedback».
export function AnalizarMiSerie({ ejercicio }: { ejercicio: string }) {
  const fichero = useRef<HTMLInputElement>(null)
  const [video, setVideo] = useState<File | null>(null)
  return (
    <>
      {/* Sin `capture`: así el móvil deja elegir entre grabar ahora o usar un vídeo de la galería */}
      <input ref={fichero} type="file" accept="video/*" className="hidden" aria-label={`Vídeo de ${ejercicio} para analizar`}
        onChange={e => { const f = e.target.files?.[0]; if (f) setVideo(f); e.target.value = '' }} />
      <button type="button" onClick={() => fichero.current?.click()}
        className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-accent/10 text-accent active:scale-95 transition-all">
        <Activity className="w-3 h-3" /> Analizar mi serie
      </button>
      {video && (
        <Suspense fallback={null}>
          <AnalizarTecnica ejercicio={ejercicio} cargar={() => Promise.resolve(video)} onCerrar={() => setVideo(null)} />
        </Suspense>
      )}
    </>
  )
}
