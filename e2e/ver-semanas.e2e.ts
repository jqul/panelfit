import { test, expect } from './support/test'
import { seedWorld, samplePlan } from './support/seed'
import { entrarComoCliente } from './support/flows'

test('el cliente puede ver las semanas siguientes de su plan, pero solo entrenar la actual', async ({ page, fake }) => {
  seedWorld(fake, { clientHasAccount: true, clientConsented: true })
  const base = samplePlan()
  const semana = (n: number, ejercicios: [string, string, string]) => ({ ...samplePlan({ exerciseNames: ejercicios }).weeks[0], label: `Semana ${n}`, isCurrent: n === 1 })
  fake.rows('planes')[0].plan = { P: { ...base, weeks: [
    base.weeks[0],
    semana(2, ['Press inclinado', 'Dominadas', 'Curl martillo']),
    semana(3, ['Sentadilla', 'Peso muerto', 'Zancadas']),
  ] } }
  await entrarComoCliente(page)
  await page.getByRole('button', { name: 'Entreno', exact: true }).click()

  const empezar = page.getByRole('button', { name: 'Empezar', exact: true })
  await expect(page.getByText('Semana actual · 1 de 3')).toBeVisible()
  await expect(empezar).toBeVisible()
  await expect(page.getByRole('button', { name: 'Semana anterior' })).toBeDisabled()

  await page.getByRole('button', { name: 'Semana siguiente' }).click()
  await expect(page.getByText('Próxima semana · 2 de 3')).toBeVisible()
  await expect(empezar).toHaveCount(0)
  await page.getByRole('button', { name: 'Ver ejercicios de DÍA A — EMPUJE' }).click()
  await expect(page.getByText('Press inclinado')).toBeVisible()

  await page.getByRole('button', { name: 'Semana siguiente' }).click()
  await expect(page.getByText('Más adelante · 3 de 3')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Semana siguiente' })).toBeDisabled()

  await page.getByRole('button', { name: 'Volver a la semana actual' }).click()
  await expect(page.getByText('Semana actual · 1 de 3')).toBeVisible()
  await expect(empezar).toBeVisible()
})
