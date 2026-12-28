import { Undo2 } from 'lucide-react'

interface Props {
  /** La serie que se acaba de marcar y aún se puede deshacer; `null` si no hay nada que deshacer */
  serie: { id: number; nombre: string; numero: number } | null
  /** Se acaba de deshacer: lo anuncia el lector de pantalla (no se ve) */
  deshecho: boolean
  onDeshacer: () => void
}

/**
 * Aviso breve tras marcar una serie, con «Deshacer». Va arriba y es estrecho (en móvil deja libres los botones de la cabecera): no tapa los botones de la serie
 * siguiente (HECHO, descanso) y deja pasar los toques por todo lo que no sea el propio botón. Un marcado nuevo lo
 * sustituye, así que marcar varias seguidas no apila avisos. La región `status` está siempre en pantalla para que el
 * lector de pantalla anuncie el cambio de texto.
 */
export function AvisoDeshacer({ serie, deshecho, onDeshacer }: Props) {
  return (
    <div role="status" aria-live="polite" className="fixed inset-x-0 z-[70] flex justify-center pointer-events-none px-4"
      style={{ top: 'calc(env(safe-area-inset-top, 0px) + 0.5rem)' }}>
      {deshecho && <span className="sr-only">Serie desmarcada</span>}
      {serie && (
        <div key={serie.id} className="pointer-events-auto max-w-full bg-ink text-white rounded-full pl-3.5 pr-1 py-1 shadow-xl flex items-center gap-1.5 border border-white/15 animate-fade-in">
          <span className="text-[13px] truncate"><span className="sr-only">{serie.nombre}: </span>Serie {serie.numero} hecha</span>
          <button onClick={onDeshacer} aria-label={`Deshacer la serie ${serie.numero} de ${serie.nombre}`}
            className="flex items-center gap-1 px-3 rounded-full bg-white/15 hover:bg-white/25 text-[13px] font-semibold flex-shrink-0"
            style={{ minHeight: 44 }}>
            <Undo2 className="w-4 h-4" aria-hidden="true" /> Deshacer
          </button>
        </div>
      )}
    </div>
  )
}
