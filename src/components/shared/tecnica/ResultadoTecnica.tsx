import { useEffect, useRef, useState } from 'react'
import { Download, Pause, Play } from 'lucide-react'
import { FASES, notaHasta, repEn, type Analisis, type EstadoComprobacion } from '../../../lib/tecnica/analisis'
import { consejoDe, encuadre, enDirecto, fotogramaEn, MARCADOR, pintarMarcador, pintarVideo } from '../../../lib/tecnica/pintar'

const TONO: Record<EstadoComprobacion, string> = { ok: 'text-ok', aviso: 'text-warn', mal: 'text-warn', info: 'text-muted' }
const PUNTO: Record<EstadoComprobacion, string> = { ok: 'bg-ok', aviso: 'bg-warn/60', mal: 'bg-warn', info: 'bg-border' }

// El resultado: el vídeo con el cuerpo y la barra dibujados y, al lado (debajo en el móvil), los números en directo.
export function ResultadoTecnica({ a, src, tam, nombre, onGuardar, onRepetir }: {
  a: Analisis; src: string; tam: { w: number; h: number }; nombre: string; onGuardar?: () => Promise<boolean>; onRepetir: () => void
}) {
  const video = useRef<HTMLVideoElement>(null), lienzo = useRef<HTMLCanvasElement>(null)
  const [i, setI] = useState(0)
  const [andando, setAndando] = useState(false)
  const [guardado, setGuardado] = useState<'no' | 'guardando' | 'si' | 'error'>('no')
  const [expo, setExpo] = useState<number | null>(null)
  const [fichero, setFichero] = useState<File | null>(null)
  const [errorVideo, setErrorVideo] = useState('')
  const e = Math.min(1, 900 / Math.max(tam.w, tam.h))
  const fin = a.t[a.t.length - 1]

  const pintar = () => {
    const v = video.current, c = lienzo.current?.getContext('2d')
    if (!v || !c || v.readyState < 2) return
    const n = fotogramaEn(a, v.currentTime)
    pintarVideo(c, a, v, n, tam.w, tam.h, e)
    setI(n)
  }
  const ir = (t: number) => { const v = video.current; if (v) { v.pause(); v.currentTime = t } }

  useEffect(() => {
    const v = video.current
    if (!v) return
    let raf = 0
    const bucle = () => { if (v.currentTime >= fin) v.pause(); pintar(); if (!v.paused) raf = requestAnimationFrame(bucle) }
    const play = () => { setAndando(true); cancelAnimationFrame(raf); raf = requestAnimationFrame(bucle) }, pausa = () => setAndando(false)
    const cargado = () => { v.currentTime = a.t[0] }
    v.addEventListener('play', play); v.addEventListener('pause', pausa); v.addEventListener('seeked', pintar); v.addEventListener('loadeddata', cargado)
    if (v.readyState >= 2) cargado()
    return () => { cancelAnimationFrame(raf); v.removeEventListener('play', play); v.removeEventListener('pause', pausa); v.removeEventListener('seeked', pintar); v.removeEventListener('loadeddata', cargado) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [a])

  const alternar = () => { const v = video.current; if (!v) return; if (!v.paused) return v.pause(); if (v.currentTime >= fin - .05) v.currentTime = a.t[0]; v.play().catch(() => {}) }

  // El vídeo con el marcador se graba reproduciéndolo entero: tarda lo que dura la serie
  const crearVideo = async () => {
    setErrorVideo(''); setFichero(null); setExpo(0)
    const v = document.createElement('video')
    try {
      const tipo = ['video/mp4;codecs=avc1.640028', 'video/mp4', 'video/webm'].find(q => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(q))
      if (!tipo) throw new Error('sin grabador')
      v.muted = true; v.playsInline = true; v.src = src
      await new Promise<void>((ok, no) => { v.onloadeddata = () => ok(); v.onerror = () => no(new Error('vídeo')) })
      await new Promise<void>(ok => { v.onseeked = () => ok(); v.currentTime = a.t[0] })
      const c = document.createElement('canvas'); c.width = MARCADOR.ancho; c.height = MARCADOR.alto
      const x = c.getContext('2d')!, peq = document.createElement('canvas'); peq.width = 27; peq.height = 48
      const cuadro = encuadre(a, tam.w, tam.h), pinta = () => pintarMarcador(x, a, v, fotogramaEn(a, v.currentTime), tam.w, tam.h, cuadro, peq)
      pinta()
      const rec = new MediaRecorder(c.captureStream(30), { mimeType: tipo, videoBitsPerSecond: 5_000_000 }), trozos: Blob[] = []
      rec.ondataavailable = q => { if (q.data.size) trozos.push(q.data) }
      const parado = new Promise<void>(ok => { rec.onstop = () => ok() })
      rec.start(); await v.play()
      await new Promise<void>(ok => { const g = () => { pinta(); setExpo(Math.min(1, (v.currentTime - a.t[0]) / (fin - a.t[0]))); if (v.currentTime >= fin || v.ended) ok(); else requestAnimationFrame(g) }; g() })
      v.pause(); await new Promise(ok => setTimeout(ok, 1200)); rec.stop(); await parado
      const ext = tipo.includes('mp4') ? 'mp4' : 'webm'
      setFichero(new File([new Blob(trozos, { type: tipo.split(';')[0] })], `${nombre.toLowerCase().replace(/[^a-z0-9áéíóúñ]+/g, '-')}-tecnica.${ext}`, { type: tipo.split(';')[0] }))
    } catch { setErrorVideo('Este navegador no ha podido crear el vídeo. Prueba en el ordenador.') } finally { v.removeAttribute('src'); setExpo(null) }
  }
  const bajar = async () => {
    if (!fichero) return
    if (navigator.canShare?.({ files: [fichero] }) && matchMedia('(pointer: coarse)').matches) { await navigator.share({ files: [fichero] }).catch(() => {}); return }
    const l = document.createElement('a'); l.href = URL.createObjectURL(fichero); l.download = fichero.name; l.click(); setTimeout(() => URL.revokeObjectURL(l.href), 5000)
  }

  const k = repEn(a, i), r = a.reps[k], empezada = i >= r.ini, cerrada = i >= r.cierre, nota = empezada ? notaHasta(r, i) : null, consejo = consejoDe(a, k)
  const mueve = a.fase[i] === 'sube' || a.fase[i] === 'baja'
  return (
    <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]" data-testid="resultado-tecnica">
      <div className="space-y-3">
        <video ref={video} src={src} muted playsInline preload="auto" className="hidden" />
        <canvas ref={lienzo} width={Math.round(tam.w * e)} height={Math.round(tam.h * e)} onClick={alternar} aria-label="Vídeo con el cuerpo y la barra dibujados" className="block mx-auto max-h-[60vh] max-w-full rounded-2xl bg-black cursor-pointer" />
        <div className="flex items-center gap-3">
          <button type="button" onClick={alternar} aria-label={andando ? 'Pausar' : 'Reproducir'} className="w-11 h-11 rounded-full bg-ink text-white flex items-center justify-center flex-shrink-0">{andando ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}</button>
          <input type="range" aria-label="Posición en la serie" min={a.t[0]} max={fin} step={.05} value={a.t[i]} onChange={q => ir(Number(q.target.value))} className="flex-1 accent-accent h-8" />
        </div>
        <ul className="flex flex-wrap gap-1.5" aria-label="Repeticiones de la serie">
          {a.reps.map((z, j) => (
            <li key={z.n}><button type="button" onClick={() => ir(a.t[z.cierre])} aria-pressed={j === k} aria-label={`Repetición ${z.n}, nota ${z.nota}`}
              className={`min-w-[3.25rem] px-2 py-1.5 rounded-xl border text-center ${j === k ? 'border-accent bg-accent/10' : 'border-border'}`}>
              <span className="block text-[11px] text-muted">{z.n}ª</span><span className={`block text-base font-bold ${z.nota >= 95 ? 'text-ok' : 'text-warn'}`}>{z.nota}</span></button></li>
          ))}
        </ul>
      </div>
      <div className="space-y-3.5">
        <div className="flex items-end justify-between gap-2">
          <div><p className="text-xs text-muted">Repetición {k + 1} de {a.reps.length}</p><p className="text-2xl font-bold tabular-nums">{(mueve ? Math.abs(a.velocidad[i]) : 0).toFixed(2).replace('.', ',')} <span className="text-sm font-normal text-muted">m/s</span></p></div>
          <p className="text-3xl font-bold tabular-nums" aria-label="Nota">{nota ?? '–'}<span className="text-sm font-normal text-muted">/100</span></p>
        </div>
        <div className="grid grid-cols-4 gap-1" aria-hidden>{FASES[a.tipo].map(f => <span key={f} className={`py-1 rounded-lg text-center text-[11px] font-semibold ${a.fase[i] === f ? 'bg-accent text-white' : 'bg-bg-alt text-muted'}`}>{f}</span>)}</div>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
          {enDirecto(a, i).map(d => <div key={d.texto} className="flex justify-between gap-2"><dt className="text-muted">{d.n ? `${d.n} · ` : ''}{d.texto}</dt><dd className="font-bold tabular-nums whitespace-nowrap">{d.valor}</dd></div>)}
        </dl>
        <ul className="space-y-1.5 border-t border-border pt-3" aria-label="Comprobaciones">
          {r.checks.map(c => { const ya = empezada && i >= c.en; return (
            <li key={c.texto} className={`flex items-center gap-2 text-sm ${ya ? '' : 'opacity-40'}`}><span className={`w-2.5 h-2.5 rounded-sm flex-shrink-0 ${ya ? PUNTO[c.estado] : 'bg-border'}`} /><span className="flex-1">{c.texto}</span><span className={`font-semibold tabular-nums ${TONO[c.estado]}`}>{ya ? c.valor : '…'}</span></li>
          ) })}
        </ul>
        {cerrada && <p className={`rounded-xl px-3.5 py-2.5 text-sm font-semibold ${consejo.estado === 'ok' ? 'bg-ok/10 text-ok' : 'bg-warn/10 text-warn'}`}>{consejo.texto}</p>}
        <div className="space-y-2 pt-1">
          {onGuardar && <button type="button" disabled={guardado === 'guardando' || guardado === 'si'} onClick={async () => { setGuardado('guardando'); setGuardado(await onGuardar() ? 'si' : 'error') }} className="w-full py-3 rounded-2xl bg-ink text-white text-sm font-bold disabled:opacity-60">
            {guardado === 'si' ? 'Guardado ✓ (solo lo ves tú)' : guardado === 'guardando' ? 'Guardando…' : 'Guardar análisis'}</button>}
          {guardado === 'error' && <p role="alert" className="text-xs text-warn">No se ha podido guardar. Vuelve a probar.</p>}
          {fichero
            ? <button type="button" onClick={bajar} className="w-full py-3 rounded-2xl border border-accent text-accent text-sm font-bold flex items-center justify-center gap-2"><Download className="w-4 h-4" /> Descargar el vídeo</button>
            : <button type="button" onClick={crearVideo} disabled={expo !== null} className="w-full py-3 rounded-2xl border border-border text-sm font-semibold">{expo !== null ? `Creando el vídeo… ${Math.round(expo * 100)} %` : 'Crear vídeo con el marcador'}</button>}
          {errorVideo && <p role="alert" className="text-xs text-warn">{errorVideo}</p>}
          <button type="button" onClick={onRepetir} className="w-full py-2 text-xs text-muted">Volver a marcar</button>
        </div>
      </div>
    </div>
  )
}
