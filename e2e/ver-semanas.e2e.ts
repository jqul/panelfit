import { test, expect } from './support/test'
import { seedWorld, samplePlan, ids } from './support/seed'
import { entrarComoCliente, entrarComoEntrenador, abrirFichaDelCliente, abrirAjustesDelPlan } from './support/flows'

const planDe = (fake: Parameters<typeof seedWorld>[0]) => fake.rows('planes').find(r => r.clientId === ids.client)!.plan.P

/** Un plan de tres semanas (la actual y dos siguientes); `ver` es lo que el entrenador deja ver al cliente. */
function planDeTresSemanas(fake: Parameters<typeof seedWorld>[0], ver: boolean) {
  const base = samplePlan()
  const semana = (n: number, ejercicios: [string, string, string]) => ({ ...samplePlan({ exerciseNames: ejercicios }).weeks[0], label: `Semana ${n}`, isCurrent: n === 1 })
  fake.rows('planes')[0].plan = { P: { ...base, verOtrasSemanas: ver || undefined, weeks: [
    base.weeks[0],
    semana(2, ['Press inclinado', 'Dominadas', 'Curl martillo']),
    semana(3, ['Sentadilla', 'Peso muerto', 'Zancadas']),
  ] } }
}

test('si el entrenador lo permite, el cliente ve las semanas siguientes de su plan pero solo entrena la actual', async ({ page, fake }) => {
  seedWorld(fake, { clientHasAccount: true, clientConsented: true })
  planDeTresSemanas(fake, true)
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

test('por defecto el cliente solo ve la semana que le toca', async ({ page, fake }) => {
  seedWorld(fake, { clientHasAccount: true, clientConsented: true })
  planDeTresSemanas(fake, false)
  await entrarComoCliente(page)
  await page.getByRole('button', { name: 'Entreno', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Empezar', exact: true })).toBeVisible()
  await expect(page.getByText('Semana actual', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Semana siguiente' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Semana anterior' })).toHaveCount(0)
})

test('el entrenador activa y desactiva que un cliente vea las demás semanas', async ({ page, fake }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  seedWorld(fake)
  planDeTresSemanas(fake, false)
  await entrarComoEntrenador(page)
  await abrirFichaDelCliente(page)
  const menu = page.getByRole('button', { name: 'Abrir menú' })
  if (await menu.isVisible().catch(() => false)) await menu.click()
  await page.getByRole('button', { name: /^Plan/ }).first().click()
  await abrirAjustesDelPlan(page)

  const interruptor = page.getByRole('switch', { name: 'El cliente puede ver las demás semanas' })
  await expect(interruptor).toHaveAttribute('aria-checked', 'false')
  await interruptor.click()
  await expect(interruptor).toHaveAttribute('aria-checked', 'true')
  await expect.poll(() => planDe(fake).verOtrasSemanas, { timeout: 15_000 }).toBe(true)
  await interruptor.click()
  await expect.poll(() => planDe(fake).verOtrasSemanas, { timeout: 15_000 }).toBe(false)
})
