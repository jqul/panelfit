// «Deshacer» al marcar una serie: lógica pura (sin React ni red). Al marcar se guarda cómo estaban la fila de series del
// ejercicio y su entrada del registro; deshacer los devuelve tal cual, incluidas las bajadas que el top set precargó.
//
// Solo vale mientras nada más haya tocado esa fila ni esa entrada del registro. Si en medio se cambió un peso, un RIR, una
// velocidad o se contestó una pregunta de ese ejercicio, deshacer machacaría ese cambio: en ese caso el aviso desaparece
// en vez de ofrecer algo que ya no es exacto.

export interface PuntoDeshacer<F, L> {
  /** Número de marcado: un marcado nuevo sustituye al anterior (solo se puede deshacer el último) */
  id: number
  /** Posición del ejercicio y de la serie en el entreno */
  ri: number
  si: number
  /** Fila de series del ejercicio justo antes y justo después de marcar (`undefined` si aún no existía) */
  filaAntes: F | undefined
  filaDespues: F
  /** Entrada del registro (`ex_{día}_r{ri}`) justo antes y justo después */
  logAntes: L | undefined
  logDespues: L
  /** Pesos que el top set precargó en las bajadas, para que el siguiente top set no los dé por tocados a mano */
  backoffAntes: Record<number, string> | undefined
}

/** ¿Sigue la fila y su registro exactamente como los dejó el marcado? */
export function sigueVigente<F, L>(p: PuntoDeshacer<F, L>, filaActual: F | undefined, logActual: L | undefined): boolean {
  return filaActual === p.filaDespues && JSON.stringify(logActual ?? null) === JSON.stringify(p.logDespues ?? null)
}

/** Series del entreno con la fila del ejercicio devuelta a como estaba (se quita si antes no existía) */
export function restaurarFila<F>(sets: Record<number, F>, p: Pick<PuntoDeshacer<F, unknown>, 'ri' | 'filaAntes'>): Record<number, F> {
  const { [p.ri]: _actual, ...resto } = sets
  return p.filaAntes === undefined ? resto : { ...resto, [p.ri]: p.filaAntes }
}

/**
 * Registros con la entrada del ejercicio devuelta a como estaba; el resto no se toca. Si antes no existía NO se borra la
 * clave: la sincronización solo sube las claves que existen, así que un borrado nunca llegaría al servidor y la serie
 * «deshecha» volvería al recargar. Se escribe la entrada vacía recibida (una entrada sin series ni fecha, que nada cuenta como entreno).
 */
export function restaurarLog<L>(logs: Record<string, L>, key: string, p: Pick<PuntoDeshacer<unknown, L>, 'logAntes'>, vacio: L): Record<string, L> {
  return { ...logs, [key]: p.logAntes ?? vacio }
}
