// El editor del plan agrupa las semanas en tramos desplegables: con años de plan, una lista de cientos de pestañas
// no deja ver la semana que toca. Solo se agrupa si el plan pasa del tamaño de un tramo; los planes cortos se ven igual.

export const SEMANAS_POR_GRUPO = 12

export interface GrupoSemanas { desde: number; hasta: number }

/** Tramos consecutivos de `tam` semanas (índices desde 0, ambos incluidos). Sin tramos si el plan cabe en uno. */
export function gruposDeSemanas(total: number, tam = SEMANAS_POR_GRUPO): GrupoSemanas[] {
  if (total <= tam) return []
  const grupos: GrupoSemanas[] = []
  for (let desde = 0; desde < total; desde += tam) grupos.push({ desde, hasta: Math.min(desde + tam, total) - 1 })
  return grupos
}

/** Índice del tramo que contiene la semana `semana`. */
export const grupoDeSemana = (semana: number, tam = SEMANAS_POR_GRUPO) => Math.floor(Math.max(0, semana) / tam)
