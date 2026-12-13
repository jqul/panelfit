import { describe, it, expect } from 'vitest'
import { gruposDeSemanas, grupoDeSemana } from './gruposSemanas'

describe('gruposDeSemanas', () => {
  it('un plan que cabe en un tramo no se agrupa', () => {
    expect(gruposDeSemanas(0)).toEqual([])
    expect(gruposDeSemanas(12)).toEqual([])
  })
  it('parte el plan en tramos de 12 y el último queda más corto', () => {
    expect(gruposDeSemanas(27)).toEqual([{ desde: 0, hasta: 11 }, { desde: 12, hasta: 23 }, { desde: 24, hasta: 26 }])
  })
  it('un tramo justo lleno no deja uno vacío', () => {
    expect(gruposDeSemanas(24)).toEqual([{ desde: 0, hasta: 11 }, { desde: 12, hasta: 23 }])
  })
  it('con años de plan salen pocos tramos', () => {
    expect(gruposDeSemanas(156)).toHaveLength(13)
  })
})

describe('grupoDeSemana', () => {
  it('dice en qué tramo cae cada semana', () => {
    expect(grupoDeSemana(0)).toBe(0)
    expect(grupoDeSemana(11)).toBe(0)
    expect(grupoDeSemana(12)).toBe(1)
    expect(grupoDeSemana(26)).toBe(2)
  })
  it('una semana negativa cuenta como la primera', () => {
    expect(grupoDeSemana(-1)).toBe(0)
  })
})
