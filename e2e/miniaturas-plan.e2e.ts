import { test, expect as expectBase } from './support/test'
import { seedWorld, samplePlan, ids } from './support/seed'
import { entrarComoEntrenador, abrirFichaDelCliente } from './support/flows'

// Al planificar, el entrenador reconoce el ejercicio por su miniatura: en las filas del plan y al elegir de la biblioteca.

test.setTimeout(120_000)
const expect = expectBase.configure({ timeout: 30_000 })

test('el editor del plan y el selector de ejercicios enseñan la miniatura', async ({ page, fake }) => {
  await page.setViewportSize({ width: 1280, height: 900 }) // en el móvil la fila del plan no tiene sitio para la miniatura
  seedWorld(fake, { clientHasAccount: true, clientConsented: true })
  const plan = fake.rows('planes')[0]
  plan.plan_borrador = { P: samplePlan() }
  plan.borrador_activo = true
  fake.seed('exercise_library', {
    id: 'ex_1', trainer_id: ids.trainer, name: 'Peso muerto rumano', description: '', category: 'Pierna', especialidades: [], videos: [], tags: [],
    use_count: 0, video_use_count: 0, created_at: 1, updated_at: 1, deleted_at: null, material: '', archived_at: null, alternativas: [],
  })
  await page.addInitScript(id => localStorage.setItem(`pf_library_default_topup_${id}`, '8'), ids.trainer)
  await entrarComoEntrenador(page)
  await abrirFichaDelCliente(page)
  await page.getByRole('button', { name: /^Plan/ }).first().click()

  // Filas del plan: Press banca, Remo con barra y Curl de bíceps tienen maniquí
  const enPlan = page.locator('.plan-grid img[src^="/ejercicios/"]')
  await expect(enPlan).toHaveCount(3)
  await expect.poll(() => enPlan.first().evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(100)

  // Selector de la biblioteca
  await page.getByRole('button', { name: /Añadir ejercicio/ }).first().click()
  await page.getByPlaceholder('Buscar en tu biblioteca...').fill('rumano')
  await expect(page.getByRole('button', { name: /Peso muerto rumano/ }).locator('img')).toHaveAttribute('src', /^\/ejercicios\/[a-z0-9-]+\.webp$/)
})
