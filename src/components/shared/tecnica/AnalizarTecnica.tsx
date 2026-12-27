import { useEffect, useRef, useState } from 'react'
import { Loader2, X } from 'lucide-react'
import { Modal } from '../Modal'
import { localDateKey } from '../../../lib/dates'
import { aGuardar, type Analisis } from '../../../lib/tecnica/analisis'
import { levantamientoDe, NOMBRE_LEVANTAMIENTO, type AnalisisGuardado, type TipoLevantamiento } from '../../../lib/tecnica/tipos'
import { ResultadoTecnica } from './ResultadoTecnica'

const TIPOS: TipoLevantamiento[] = ['sentadilla', 'banca', 'muerto']
const reloj = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0').replace('.', ',')}`
const COLOCACION: Record<TipoLevantamiento, string> = {
  sentadilla: 'Para en un momento en que se vea el disco entero (de pie, antes de bajar).',
  banca: 'Para en un momento en que se vea el disco entero (por ejemplo, con la barra en el pecho).',
  muerto: 'Para en un momento en que se vea el disco entero (por ejemplo, con la barra arriba).',
}

// Los vídeos que comprime la app (lib/videoCompress) salen sin duración (Infinity): al saltar al final, el navegador
// recorre el fichero y la calcula.
async function duracionReal(v: HTMLVideoElement): Promise<number> {
  if (!Number.isFinite(v.duration)) await new Promise<void>(ok => {
    const listo = () => { if (Number.isFinite(v.duration)) { v.removeEventListener('durationchange', listo); ok() } }
    v.addEventListener('durationchange', listo)
    v.currentTime = 1e7
  })
  return v.duration
}

// Analizar la técnica de una serie en vídeo (lib/tecnica). Se marca el tramo, se toca el disco y todo se calcula en
// este dispositivo. `cargar` trae el vídeo: hace falta el fichero entero para poder ir fotograma a fotograma.
// Sin `onGuardar` es el cliente analizando su propia serie: no se guarda nada y el aviso lo deja claro.
export function AnalizarTecnica({ cargar, ejercicio, onGuardar, onCerrar }: {
  cargar: () => Promise<Blob>; ejercicio: string
  onGuardar?: (a: AnalisisGuardado, ejercicio: string) => Promise<boolean>; onCerrar: () => void
}) {
  const [tipo, setTipo] = useState<TipoLevantamiento | null>(() => levantamientoDe(ejercicio))
  const [src, setSrc] = useState<string | null>(null)
  const [dur, setDur] = useState(0)
  const [t, setT] = useState(0)
  const [desde, setDesde] = useState(0)
  const [hasta, setHasta] = useState(0)
  const [disco, setDisco] = useState<{ t: number; x: number; y: number; d: number } | null>(null)
  const [tam, setTam] = useState({ w: 1, h: 1 }) // tamaño real del vídeo
  const [p, setP] = useState<{ v: number; texto: string } | null>(null)
  const [error, setError] = useState('')
  const [a, setA] = useState<Analisis | null>(null)
  const video = useRef<HTMLVideoElement>(null)
  const cancelado = useRef(false)

  useEffect(() => {
    let url: string | null = null, vivo = true
    cargar().then(b => { if (!vivo) return; url = URL.createObjectURL(b); setSrc(url) }).catch(() => vivo && setError('No se ha podido abrir el vídeo.'))
    return () => { vivo = false; cancelado.current = true; if (url) URL.revokeObjectURL(url) }
    // El vídeo se carga una vez al abrir
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const ir = (s: number) => { const v = video.current; if (!v) return; v.pause(); v.currentTime = s; setT(s) }
  const tocar = (e: React.MouseEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    video.current?.pause()
    const x = (e.clientX - r.left) / r.width * tam.w, y = (e.clientY - r.top) / r.height * tam.h
    setDisco(d => ({ t: video.current?.currentTime ?? t, x, y, d: d?.d ?? Math.min(tam.w, tam.h) * .33 }))
    setError('')
  }

  const analizar = async () => {
    const v = video.current
    if (!v || !tipo || !disco) return
    cancelado.current = false
    setError(''); setP({ v: 0, texto: 'Preparando el detector' })
    try {
      v.pause()
      const { analizarVideo } = await import('../../../lib/tecnica/motor')
      const r = await analizarVideo({ video: v, tipo, desde, hasta, disco, progreso: (q, texto) => setP({ v: q, texto }), cancelado: () => cancelado.current })
      if (!cancelado.current) setA(r)
    } catch (e) {
      if (!cancelado.current) setError(e instanceof Error ? e.message : 'No se ha podido analizar el vídeo.')
    } finally { setP(null) }
  }

  const listo = !!tipo && !!disco && disco.t >= desde && disco.t <= hasta
  return (
    <Modal open plain onClose={() => { if (!p) onCerrar() }} ariaLabel="Analizar técnica" maxWidth="max-w-3xl">
      <div className="flex items-center gap-3 px-5 py-4 border-b border-border flex-shrink-0">
        <div className="flex-1 min-w-0">
          <p className="font-serif font-bold text-lg truncate">📐 {ejercicio || 'Analizar técnica'}</p>
          <p className="text-[11px] text-muted">Beta · medidas aproximadas, orientativas{onGuardar ? "" : "; no sustituyen a tu entrenador"}. El vídeo se analiza en este dispositivo{onGuardar ? "" : " y no se guarda ni se envía"}.</p>
        </div>
        <button type="button" onClick={onCerrar} aria-label="Cerrar" className="p-2.5 rounded-xl hover:bg-bg-alt text-muted"><X className="w-4 h-4" /></button>
      </div>
      <div className="p-4 overflow-y-auto flex-1 min-h-0 space-y-4">
        {/* El mismo vídeo sirve para marcar, para analizar y para el resultado: por eso no se desmonta */}
        <div className={a ? 'hidden' : 'space-y-4'}>
          {!src && !error && <div className="h-72 rounded-2xl bg-bg-alt animate-pulse" />}
          {src && (
            <div className="flex justify-center">
              <div onClick={p ? undefined : tocar} role="button" tabIndex={-1} aria-label="Vídeo: toca el centro del disco" className="relative inline-block cursor-crosshair select-none">
                <video ref={video} src={src} muted playsInline preload="auto" className="block max-h-[52vh] max-w-full rounded-2xl bg-black"
                  onLoadedMetadata={async e => { const v = e.currentTarget; setTam({ w: v.videoWidth, h: v.videoHeight }); const d = await duracionReal(v); setDur(d); setHasta(d); v.currentTime = .05 }}
                  onError={() => setError('Este navegador no puede abrir el vídeo. Prueba con otro o en el ordenador.')}
                  onTimeUpdate={e => { if (!p) setT(e.currentTarget.currentTime) }} />
                {disco && !p && <span aria-hidden data-testid="circulo-disco" className="absolute rounded-full border-[3px] border-[#ffd9a0] pointer-events-none shadow-[0_0_0_2px_rgba(0,0,0,.4)]"
                  style={{ left: `${(disco.x - disco.d / 2) / tam.w * 100}%`, top: `${(disco.y - disco.d / 2) / tam.h * 100}%`, width: `${disco.d / tam.w * 100}%`, height: `${disco.d / tam.h * 100}%` }}>
                  <span className="absolute left-1/2 top-1/2 w-2 h-2 -ml-1 -mt-1 rounded-full bg-[#ffd9a0]" /></span>}
              </div>
            </div>
          )}
          {p && (
            <div className="rounded-2xl bg-bg-alt/60 p-4 space-y-2" role="status">
              <p className="text-sm font-semibold flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin text-accent" /> {p.texto}… {Math.round(p.v * 100)} %</p>
              <div className="h-2 rounded-full bg-border overflow-hidden"><div className="h-full bg-accent transition-all" style={{ width: `${p.v * 100}%` }} /></div>
              <p className="text-[11px] text-muted">Tarda uno o dos minutos. No cierres ni cambies de pantalla. La primera vez descarga el detector.</p>
            </div>
          )}
          {src && dur > 0 && !p && (<>
            <div className="space-y-2">
              <label className="block text-xs font-semibold">Mover el vídeo <span className="font-normal text-muted">· {reloj(t)} de {reloj(dur)}</span>
                <input type="range" min={0} max={dur} step={.05} value={t} onChange={e => ir(Number(e.target.value))} className="w-full accent-accent mt-1.5 h-8" /></label>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => { setDesde(t); if (hasta <= t) setHasta(dur) }} className="py-2.5 rounded-xl border border-border text-xs font-semibold">La serie empieza aquí <span className="block font-normal text-muted">{reloj(desde)}</span></button>
                <button type="button" onClick={() => { setHasta(t); if (desde >= t) setDesde(0) }} className="py-2.5 rounded-xl border border-border text-xs font-semibold">La serie acaba aquí <span className="block font-normal text-muted">{reloj(hasta)}</span></button>
              </div>
            </div>
            <fieldset>
              <legend className="text-xs font-semibold mb-1.5">Ejercicio</legend>
              <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Ejercicio">
                {TIPOS.map(k => <button key={k} type="button" role="radio" aria-checked={tipo === k} onClick={() => setTipo(k)} className={`py-2.5 rounded-xl text-xs font-semibold border ${tipo === k ? 'bg-ink text-white border-ink' : 'border-border text-muted'}`}>{NOMBRE_LEVANTAMIENTO[k]}</button>)}
              </div>
            </fieldset>
            <div className="rounded-2xl bg-accent/5 border border-accent/20 p-3.5 space-y-2">
              <p className="text-sm font-semibold">{disco ? 'Ajusta el círculo al borde del disco' : 'Toca el centro del disco en el vídeo'}</p>
              <p className="text-xs text-muted">{tipo ? COLOCACION[tipo] : 'Para en un momento en que se vea el disco entero.'} El disco grande (45 cm) es la regla para los centímetros.</p>
              {disco && <label className="block text-xs font-semibold">Tamaño del círculo
                <input type="range" min={Math.min(tam.w, tam.h) * .06} max={Math.min(tam.w, tam.h) * .95} step={1} value={disco.d} onChange={e => setDisco({ ...disco, d: Number(e.target.value) })} className="w-full accent-accent mt-1 h-8" /></label>}
              {disco && (disco.t < desde || disco.t > hasta) && <p className="text-xs text-warn">El disco está marcado fuera de la serie: márcalo dentro del tramo.</p>}
            </div>
            <button type="button" onClick={analizar} disabled={!listo} className="w-full py-3.5 rounded-2xl bg-ink text-white text-sm font-bold disabled:opacity-40">Analizar la serie</button>
          </>)}
          {error && <p role="alert" className="text-sm text-warn">{error}</p>}
        </div>
        {a && video.current && src && (
          <ResultadoTecnica a={a} src={src} tam={tam} nombre={ejercicio || NOMBRE_LEVANTAMIENTO[a.tipo]} onRepetir={() => setA(null)}
            onGuardar={onGuardar && (() => onGuardar(aGuardar(a, localDateKey()), ejercicio || NOMBRE_LEVANTAMIENTO[a.tipo]))} />
        )}
      </div>
    </Modal>
  )
}
