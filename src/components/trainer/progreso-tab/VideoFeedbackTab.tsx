import { useState, useEffect, useRef, lazy, Suspense } from 'react'
import { Video, Clock, MessageCircle, Send, X, Upload, Loader2 } from 'lucide-react'
import { ClientData } from '../../../types'
import { supabase } from '../../../lib/supabase'
import { EmptyState } from './helpers'
import { DEMO_VIDEO_FEEDBACK_MAP } from '../../../lib/demo-data'
import { SignedVideo } from '../../shared/SignedMedia'
import { Modal } from '../../shared/Modal'
import { toast } from '../../shared/Toast'
import { TarjetaAnalisis } from '../../shared/tecnica/TarjetaAnalisis'
import { getSignedUrl } from '../../../lib/signedMedia'
import { borrarAnalisis, compartirAnalisis, guardarAnalisis, leerAnalisis, type AnalisisFila } from '../../../lib/tecnica/guardados'

// Análisis de técnica (beta): se descarga solo al usarlo
const AnalizarTecnica = lazy(() => import('../../shared/tecnica/AnalizarTecnica').then(m => ({ default: m.AnalizarTecnica })))

interface VideoFeedbackRow {
  id: string
  trainer_id: string
  client_id: string
  exercise_name: string
  video_url: string
  client_note: string | null
  trainer_comment: string | null
  trainer_comment_video_url: string | null
  status: 'pendiente' | 'comentado'
  created_at: number
  commented_at: number | null
}

export function VideoFeedbackTab({ client }: { client: ClientData }) {
  const [videos, setVideos] = useState<VideoFeedbackRow[]>([])
  const [loading, setLoading] = useState(true)
  const [activeVideo, setActiveVideo] = useState<VideoFeedbackRow | null>(null)
  const [comment, setComment] = useState('')
  const [sending, setSending] = useState(false)
  const [uploadingReply, setUploadingReply] = useState(false)
  const replyFileRef = useRef<HTMLInputElement>(null)
  // Análisis de técnica: los guardados y el vídeo que se está analizando (uno del cliente o un fichero del entrenador)
  const [analisis, setAnalisis] = useState<AnalisisFila[]>([])
  const [analizando, setAnalizando] = useState<{ ejercicio: string; videoId: string | null; cargar: () => Promise<Blob> } | null>(null)
  const ficheroRef = useRef<HTMLInputElement>(null)

  useEffect(() => { loadVideos(); leerAnalisis(client.id).then(setAnalisis) }, [client.id])

  const analizarDelCliente = (v: VideoFeedbackRow) => setAnalizando({
    ejercicio: v.exercise_name, videoId: v.id,
    cargar: async () => {
      const url = await getSignedUrl('client-videos', v.video_url)
      const r = url ? await fetch(url) : null
      if (!r?.ok) throw new Error('vídeo')
      return r.blob()
    },
  })
  const tarjeta = (a: AnalisisFila, conNombre = true) => (
    <TarjetaAnalisis key={a.id} a={a} conNombre={conNombre}
      onCompartir={async v => {
        if (!await compartirAnalisis(client.id, a.id, v)) { toast('No se ha podido cambiar', 'warn'); return }
        setAnalisis(l => l.map(q => q.id === a.id ? { ...q, compartido: v } : q))
        toast(v ? 'El cliente ya lo ve en sus vídeos' : 'Ya no lo ve el cliente', 'ok')
      }}
      onBorrar={async () => { if (await borrarAnalisis(client.id, a.id)) setAnalisis(l => l.filter(q => q.id !== a.id)); else toast('No se ha podido borrar', 'warn') }} />
  )
  const herramienta = (<>
    <input ref={ficheroRef} type="file" accept="video/*" className="hidden" aria-label="Vídeo para analizar"
      onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) setAnalizando({ ejercicio: '', videoId: null, cargar: async () => f }) }} />
    <button type="button" onClick={() => ficheroRef.current?.click()} className="w-full flex items-center justify-center gap-2 py-3 border-2 border-dashed border-border rounded-2xl text-sm font-semibold text-muted hover:border-accent hover:text-accent">
      📐 Analizar la técnica de un vídeo <span className="text-[11px] font-normal">(beta)</span>
    </button>
    {analizando && (
      <Suspense fallback={null}>
        <AnalizarTecnica ejercicio={analizando.ejercicio} cargar={analizando.cargar} onCerrar={() => setAnalizando(null)}
          onGuardar={async (a, ejercicio) => { const f = await guardarAnalisis(client.id, ejercicio, a, analizando.videoId); if (f) setAnalisis(l => [f, ...l]); return !!f }} />
      </Suspense>
    )}
  </>)

  const loadVideos = async () => {
    setLoading(true)
    if (client.id.startsWith('demo-client-')) {
      setVideos((DEMO_VIDEO_FEEDBACK_MAP[client.id] || []) as VideoFeedbackRow[])
      setLoading(false)
      return
    }
    const { data } = await supabase.from('video_feedback').select('*').eq('client_id', client.id).order('created_at', { ascending: false })
    if (data) setVideos(data as VideoFeedbackRow[])
    setLoading(false)
  }

  const sendComment = async (videoId: string) => {
    if (!comment.trim()) return
    setSending(true)
    const { error } = client.id.startsWith('demo-client-')
      ? { error: null }
      : await supabase.from('video_feedback')
        .update({ trainer_comment: comment.trim(), status: 'comentado', commented_at: Date.now() })
        .eq('id', videoId)
    setSending(false)
    if (error) return
    setVideos(v => v.map(vid => vid.id === videoId ? { ...vid, trainer_comment: comment.trim(), status: 'comentado', commented_at: Date.now() } : vid))
    setComment('')
    setActiveVideo(null)
  }

  const uploadReplyVideo = async (videoId: string, file: File) => {
    setUploadingReply(true)
    if (client.id.startsWith('demo-client-')) {
      const url = URL.createObjectURL(file)
      setVideos(v => v.map(vid => vid.id === videoId ? { ...vid, trainer_comment_video_url: url, status: 'comentado', commented_at: Date.now() } : vid))
      setActiveVideo(v => v && v.id === videoId ? { ...v, trainer_comment_video_url: url, status: 'comentado' } : v)
      setUploadingReply(false)
      return
    }
    try {
      const ext = file.name.split('.').pop() || 'mp4'
      // El id del cliente va primero: la política de Storage de client-videos
      // comprueba que la primera carpeta sea un cliente del entrenador (con
      // `reply/…` la subida se rechazaba siempre). Se guarda solo la ruta; la
      // vista firma una URL temporal al reproducir.
      const path = `${client.id}/reply/${videoId}_${Date.now()}.${ext}`
      const { error: uploadErr } = await supabase.storage.from('client-videos').upload(path, file)
      if (uploadErr) throw uploadErr
      const { error } = await supabase.from('video_feedback')
        .update({ trainer_comment_video_url: path, status: 'comentado', commented_at: Date.now() })
        .eq('id', videoId)
      if (error) throw error
      setVideos(v => v.map(vid => vid.id === videoId ? { ...vid, trainer_comment_video_url: path, status: 'comentado', commented_at: Date.now() } : vid))
      setActiveVideo(v => v && v.id === videoId ? { ...v, trainer_comment_video_url: path, status: 'comentado' } : v)
    } catch {
      // silencioso: el botón vuelve a estar disponible para reintentar
    } finally {
      setUploadingReply(false)
    }
  }

  if (loading) return (
    <div className="space-y-3">{[1,2].map(i => <div key={i} className="h-20 bg-card border border-border rounded-2xl animate-pulse" />)}</div>
  )

  if (!videos.length) return (
    <div className="space-y-4">
      <EmptyState icon={<Video className="w-8 h-8 opacity-30" />} text="Sin vídeos enviados aún"
        sub="Aparecerán aquí cuando el cliente pida feedback de técnica desde su entreno" />
      {herramienta}
      {analisis.map(a => tarjeta(a))}
    </div>
  )

  const pendientes = videos.filter(v => v.status === 'pendiente')
  const comentados = videos.filter(v => v.status === 'comentado')

  const sueltos = analisis.filter(a => !a.videoId || !videos.some(v => v.id === a.videoId))

  return (
    <div className="space-y-5">
      {herramienta}
      {pendientes.length > 0 && (
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-warn mb-2">Pendientes de comentar ({pendientes.length})</p>
          <div className="space-y-2">
            {pendientes.map(v => (
              <VideoFeedbackCard key={v.id} video={v} onOpen={() => { setActiveVideo(v); setComment('') }} />
            ))}
          </div>
        </div>
      )}

      {comentados.length > 0 && (
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-muted mb-2">Ya comentados ({comentados.length})</p>
          <div className="space-y-2">
            {comentados.map(v => (
              <VideoFeedbackCard key={v.id} video={v} onOpen={() => { setActiveVideo(v); setComment(v.trainer_comment || '') }} />
            ))}
          </div>
        </div>
      )}

      {sueltos.length > 0 && (
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-muted mb-2">Análisis de técnica ({sueltos.length})</p>
          <div className="space-y-2">{sueltos.map(a => tarjeta(a))}</div>
        </div>
      )}

      {/* Modal de revisión */}
      {activeVideo && !analizando && (
        <Modal open plain onClose={() => setActiveVideo(null)} ariaLabel="Revisión de vídeo" maxWidth="max-w-md">
            <div className="flex items-center justify-between p-5 pb-3 border-b border-border flex-shrink-0">
              <div>
                <p className="font-serif font-bold text-lg">{activeVideo.exercise_name}</p>
                <p className="text-[11px] text-muted">{new Date(activeVideo.created_at).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}</p>
              </div>
              <button onClick={() => setActiveVideo(null)} className="p-2 rounded-xl hover:bg-bg-alt text-muted"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-5 pt-4 space-y-4 overflow-y-auto flex-1 min-h-0">
              <SignedVideo bucket="client-videos" src={activeVideo.video_url} className="w-full rounded-2xl bg-black max-h-80" />
              <button type="button" onClick={() => analizarDelCliente(activeVideo)} className="w-full py-3 rounded-xl border border-accent/40 bg-accent/5 text-accent text-sm font-bold">📐 Analizar técnica <span className="text-[11px] font-normal">(beta)</span></button>
              {analisis.filter(a => a.videoId === activeVideo.id).map(a => tarjeta(a, false))}

              {activeVideo.client_note && (
                <div className="bg-bg rounded-xl p-3">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-muted mb-1">Nota del cliente</p>
                  <p className="text-sm">{activeVideo.client_note}</p>
                </div>
              )}

              <div className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-muted">Tu comentario sobre la técnica</p>
                <textarea value={comment} onChange={e => setComment(e.target.value)}
                  placeholder="Ej: Baja un poco más la cadera en la sentadilla, las rodillas se van hacia dentro..."
                  rows={4}
                  className="w-full px-3 py-2.5 bg-bg border border-border rounded-xl text-sm outline-none resize-none" />
                <button onClick={() => sendComment(activeVideo.id)} disabled={!comment.trim() || sending}
                  className="w-full flex items-center justify-center gap-2 py-3 bg-ink text-white rounded-xl text-sm font-bold disabled:opacity-40">
                  <Send className="w-4 h-4" /> {sending ? 'Enviando...' : 'Enviar comentario'}
                </button>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-muted">O responde con vídeo</p>
                {activeVideo.trainer_comment_video_url && (
                  <SignedVideo bucket="client-videos" src={activeVideo.trainer_comment_video_url} className="w-full rounded-2xl bg-black max-h-60" />
                )}
                <input ref={replyFileRef} type="file" accept="video/*" className="hidden"
                  onChange={e => { const f = e.target.files?.[0]; if (f) uploadReplyVideo(activeVideo.id, f) }} />
                <button onClick={() => replyFileRef.current?.click()} disabled={uploadingReply}
                  className="w-full flex items-center justify-center gap-2 py-3 border-2 border-dashed border-border rounded-xl text-sm font-semibold text-muted hover:border-accent hover:text-accent transition-all disabled:opacity-50">
                  {uploadingReply ? <><Loader2 className="w-4 h-4 animate-spin" /> Subiendo...</> : <><Upload className="w-4 h-4" /> Grabar o subir vídeo de respuesta</>}
                </button>
              </div>
            </div>
          </Modal>
      )}
    </div>
  )
}

function VideoFeedbackCard({ video, onOpen }: { video: VideoFeedbackRow; onOpen: () => void }) {
  const isPending = video.status === 'pendiente'
  return (
    <button onClick={onOpen}
      className={`w-full flex items-center gap-3 px-4 py-3 rounded-2xl border text-left transition-all ${
        isPending ? 'bg-warn/5 border-warn/20' : 'bg-card border-border'
      }`}>
      <div className="w-10 h-10 rounded-xl bg-ink flex items-center justify-center flex-shrink-0">
        <Video className="w-4 h-4 text-white" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold truncate">{video.exercise_name}</p>
        <div className="flex items-center gap-1.5 mt-0.5">
          <Clock className="w-2.5 h-2.5 text-muted" />
          <p className="text-[11px] text-muted">{new Date(video.created_at).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}</p>
          {video.client_note && <MessageCircle className="w-2.5 h-2.5 text-accent ml-1" />}
        </div>
      </div>
      {isPending ? (
        <span className="text-[11px] font-bold text-warn bg-warn/10 px-2 py-1 rounded-full flex-shrink-0">Pendiente</span>
      ) : (
        <span className="text-[11px] font-bold text-ok bg-ok/10 px-2 py-1 rounded-full flex-shrink-0">✓ Comentado</span>
      )}
    </button>
  )
}
