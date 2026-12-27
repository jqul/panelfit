// Vídeos de ejercicios de MoveKit (https://movekit.com): SOLO PARA USO PERSONAL del dueño de la cuenta.
//
// Los vídeos de previews.movekit.com son una vista previa de evaluación (480p, con marca de agua) y su licencia
// «solo desarrollo, staging y evaluación» no permite ofrecerlos en producción. Por eso no son una función de PanelFit:
// solo salen cuando el perfil del entrenador lo activa expresamente (interruptor `movekit` en `entrenadores.profile`,
// que se escribe a mano en la base de datos) y, en la vista del cliente, únicamente para los clientes que ese
// interruptor nombra. Para cualquier otra cuenta nada de esto se descarga ni se pide a MoveKit.

const BASE = 'https://previews.movekit.com/exercises'

/** Vídeo (mp4, ~150 kB, en bucle) y miniatura de un ejercicio de MoveKit. */
export function urlsMovekit(slug: string): { video: string; poster: string } {
  const s = encodeURIComponent(slug)
  return { video: `${BASE}/${s}/video.mp4`, poster: `${BASE}/${s}/poster-thumb.webp` }
}

type ConInterruptor = { movekit?: { entrenador?: unknown; clientes?: unknown } | null }
const interruptor = (profile: unknown) => (profile && typeof profile === 'object' ? (profile as ConInterruptor).movekit : null)

/** El propio entrenador ve los vídeos en su panel (biblioteca de ejercicios). Solo con `entrenador: true` exacto. */
export const movekitEnPanel = (profile: unknown): boolean => interruptor(profile)?.entrenador === true

/** Un cliente ve los vídeos en su ficha solo si su id está en `clientes` (p. ej. el propio entrenador entrenando). */
export const movekitParaCliente = (profile: unknown, clienteId?: string): boolean => {
  const c = interruptor(profile)?.clientes
  return !!clienteId && Array.isArray(c) && c.includes(clienteId)
}
