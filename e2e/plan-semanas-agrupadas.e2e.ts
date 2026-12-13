import { test, expect } from './support/test'
import { seedWorld, samplePlan } from './support/seed'
import { entrarComoEntrenador, abrirFichaDelCliente } from './support/flows'

const fecha = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

test('en un plan largo, las semanas van en tramos desplegables y se abre el de la semana actual', async ({ page, fake }) => {
  seedWorld(fake, { clientHasAccount: true, clientConsented: true })
  // 30 semanas; el plan empezó hace 14 semanas, así que el cliente está en la 15 (la 3.ª del segundo tramo)
  const base = samplePlan()
  const inicio = new Date(); inicio.setDate(inicio.getDate() - 14 * 7)
  fake.rows('planes')[0].plan = { P: { ...base, fechaInicio: fecha(inicio), weeks: Array.from({ length: 30 }, (_, i) => ({ ...base.weeks[0], label: `Semana ${i + 1}`, isCurrent: false })) } }

  await entrarComoEntrenador(page)
  await abrirFichaDelCliente(page)
  await page.getByRole('button', { name: 'Abrir menú' }).click()
  await page.getByRole('button', { name: /^Plan/ }).first().click()

  const tramo1 = page.getByRole('button', { name: 'Semanas 1 a 12' })
  const tramo2 = page.getByRole('button', { name: 'Semanas 13 a 24' })
  const tramo3 = page.getByRole('button', { name: 'Semanas 25 a 30' })
  await expect(tramo1).toHaveAttribute('aria-expanded', 'false')
  await expect(tramo2).toHaveAttribute('aria-expanded', 'true')
  await expect(tramo3).toHaveAttribute('aria-expanded', 'false')
  await expect(tramo2).toContainText('Semana actual aquí')

  // Solo se ven las pestañas del tramo abierto
  await expect(page.getByRole('button', { name: /^Semana 15\b/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /^Semana 3\b/ })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /^Semana 27\b/ })).toHaveCount(0)

  // Se despliega otro tramo y se elige una de sus semanas
  await tramo3.click()
  await page.getByRole('button', { name: /^Semana 27\b/ }).click()
  await expect(page.locator('input[value="Semana 27"]')).toHaveCount(1) // el nombre de la semana abierta es el de la 27

  // El tramo de la semana abierta se puede plegar y lo dice
  await tramo3.click()
  await expect(tramo3).toHaveAttribute('aria-expanded', 'false')
  await expect(tramo3).toContainText('abierta: Semana 27')
})

test('un plan corto sigue con sus pestañas de siempre, sin tramos', async ({ page, fake }) => {
  seedWorld(fake, { clientHasAccount: true, clientConsented: true })
  await entrarComoEntrenador(page)
  await abrirFichaDelCliente(page)
  await page.getByRole('button', { name: 'Abrir menú' }).click()
  await page.getByRole('button', { name: /^Plan/ }).first().click()
  await expect(page.getByRole('button', { name: /^Semana 1\b/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /^Semanas \d+ a \d+/ })).toHaveCount(0)
})
