import { Eye, EyeOff, Trash2 } from 'lucide-react'
import type { AnalisisFila } from '../../../lib/tecnica/guardados'
import { avisoPrincipal, resumenAnalisis } from '../../../lib/tecnica/tipos'

const tono = (n: number) => n >= 95 ? 'bg-ok/10 text-ok' : n >= 80 ? 'bg-warn/10 text-warn' : 'bg-warn/20 text-warn'

// Un análisis de técnica guardado: las repeticiones con su nota y lo que hay que corregir. El entrenador puede
// compartirlo con el cliente o borrarlo; el cliente solo recibe los compartidos.
export function TarjetaAnalisis({ a, onCompartir, onBorrar, conNombre = true }: {
  a: AnalisisFila; onCompartir?: (v: boolean) => void; onBorrar?: () => void; conNombre?: boolean
}) {
  const aviso = avisoPrincipal(a)
  return (
    <article aria-label={`Análisis de técnica de ${a.ejercicio}`} className="rounded-2xl border border-border bg-card p-3.5 space-y-2.5">
      <div className="flex items-start gap-2">
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold">📐 {conNombre ? a.ejercicio : 'Análisis de técnica'}</p>
          <p className="text-[11px] text-muted">{new Date(a.fecha + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })} · {resumenAnalisis(a)}</p>
        </div>
        {onBorrar && <button type="button" onClick={onBorrar} aria-label={`Borrar el análisis de ${a.ejercicio}`} className="p-2 -m-1 text-muted hover:text-warn rounded-lg"><Trash2 className="w-4 h-4" /></button>}
      </div>
      <ul className="flex flex-wrap gap-1.5" aria-label="Repeticiones">
        {a.reps.map(r => (
          <li key={r.n} className={`px-2 py-1 rounded-lg text-[11px] font-semibold ${tono(r.nota)}`} title={r.aviso}>
            {r.n}ª · {r.nota} <span className="font-normal opacity-80">{r.velocidad.toFixed(2).replace('.', ',')} m/s{r.pausa !== undefined ? ` · pausa ${r.pausa.toFixed(1).replace('.', ',')} s` : ''}</span>
          </li>
        ))}
      </ul>
      <p className={`text-xs ${aviso ? 'text-ink' : 'text-ok'}`}>{aviso ?? 'Serie sin avisos'}</p>
      {onCompartir && (
        <button type="button" role="switch" aria-checked={a.compartido} aria-label="Compartir con el cliente" onClick={() => onCompartir(!a.compartido)}
          className={`w-full flex items-center justify-center gap-2 py-2 rounded-xl text-xs font-semibold border ${a.compartido ? 'bg-accent/10 border-accent/30 text-accent' : 'border-border text-muted hover:text-ink'}`}>
          {a.compartido ? <><Eye className="w-3.5 h-3.5" /> El cliente lo ve</> : <><EyeOff className="w-3.5 h-3.5" /> Solo lo ves tú · Compartir</>}
        </button>
      )}
    </article>
  )
}
